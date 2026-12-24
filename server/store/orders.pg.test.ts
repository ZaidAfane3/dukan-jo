/* The orders he keeps himself and his reports, one change at a time (server/store/ownOrders.ts, rules/reports.ts), on a
   real Postgres: an order's stage, stock, discount uses, refund and history are kept together or not at all, and no
   number is given twice. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a
   database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_orders_test npx vitest run server/store/orders.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { monthOf, monthSpan } from "@/components/closedMonths";
import { REQUEST_KEY } from "@/components/sendChange";
import type { StatusKey } from "@/components/ordersContent";

vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* every query sent, and the next one whose words match fails, or is done with its answer lost. A COMMIT: only of a change
   that kept its answer, never of a sweep that runs beside it. */
const sent: string[] = [];
const answered = new WeakSet<pg.Client>();
let fail: RegExp | null = null;
let lose: RegExp | null = null;
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  sent.push(text);
  if (/^BEGIN/.test(text)) answered.delete(this);
  if (/INSERT INTO request_answers/.test(text)) answered.add(this);
  const beside = /^COMMIT/.test(text) && !answered.has(this);
  if (!beside && lose?.test(text)) {
    lose = null;
    return (send.apply(this, a) as Promise<unknown>).then(() => Promise.reject(new Error("lost")));
  }
  if (beside || !fail?.test(text)) return send.apply(this, a);
  fail = null;
  const done = a[a.length - 1];
  const e = new Error("forced");
  if (typeof done === "function") return void (done as (e: unknown) => void)(e);
  return Promise.reject(e);
};

describe.skipIf(!ok)("his own orders on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; cookie: string; slug: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Any = Record<string, any>;
  const CODE = { id: "c1", type: 0, name: "Ten", code: "TEN10", kind: "percent", value: 10, limit: 0, used: 0, active: true, dtype: "order" };
  const PRODUCTS = [
    { id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard", cost: 4, sku: "OUD" },
    { id: 2, name: "Shirt", price: 7.5, kind: "clothing", sizes: [{ name: "M", quantity: 3 }, { name: "L", quantity: 5 }], quantity: 8 },
    { id: 3, name: "Hidden", price: 2.25, quantity: 4, kind: "standard", hidden: true },
  ];

  async function store(data: Record<string, unknown> = {}, plan: string | null = "pro"): Promise<Store> {
    const k = ++n;
    const email = `o${k}@example.test`;
    const slug = `own-${k}`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3) ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = $3`, [id, slug, plan]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash", "cliq"] };
    for (const [key, value] of Object.entries({ "seen-setup": setup, "seen-storefront": {}, "seen-products": PRODUCTS, "seen-coupons": [CODE], ...data })) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, email, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const req = (s: Store, path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const route = () => import("@/app/api/store/change/[kind]/[id]/route");
  type Answer = { status: number; body: Any };
  const post = async (s: Store, kind: string, id: string | number, ops: object[], key?: string, via = route()): Promise<Answer> => {
    const r = await (await via).POST(req(s, `/api/store/change/${kind}/${id}`, "POST", { do: ops.map((o) => ({ kind, id: String(id), ...o })) }, key ? { [REQUEST_KEY]: key } : {}));
    return { status: r.status, body: await r.json() };
  };
  const ask = (s: Store, op: string, id: string | number, parts: object = {}, key?: string) => post(s, "orders", id, [{ op, ...parts }], key);
  const move = (s: Store, id: number, from: string, to: string, key?: string) => ask(s, "move", id, { moves: [{ id, from, to }] }, key);
  const form = () => `n${(++n).toString(36).padStart(10, "0")}`;
  const phone = () => `079${1_000_000 + ((++n * 7919) % 8_999_999)}`;
  const WORDS = { customer: "Ali Hasan", phone: "0791234567", way: "own", city: "Amman", address: "Street 5", fee: "2", pay: "cash", lines: [{ id: 1, qty: 2 }] };
  const add = (s: Store, o: { id?: string; value?: object; expect?: number; key?: string } = {}) => ask(s, "add", o.id ?? form(), { value: { ...WORDS, ...o.value }, expect: o.expect ?? 22 }, o.key);
  const CART = { name: "Sara Ali", phone: "0791112223", email: "", fulfil: "pickup", city: "", address: "", note: "", deliveryNote: "", pay: "cash", lines: [{ id: 1, qty: 2 }] };
  const preview = (s: Store, o: { id?: string; value?: object; expect?: number; feeOpen?: boolean; key?: string } = {}) => ask(s, "preview", o.id ?? form(), { value: { ...CART, ...o.value }, expect: o.expect ?? 20, ...(o.feeOpen === undefined ? {} : { feeOpen: o.feeOpen }) }, o.key);
  const numbered = async (r: Promise<Answer>): Promise<number> => {
    const { status, body } = await r;
    expect(status, JSON.stringify(body)).toBe(200);
    return body.data.number ?? body.data.placed.number;
  };
  const PREVIEW_CODE = { value: { code: "TEN10" }, expect: 18 };

  const saved = async (s: Store, key: string): Promise<Any[]> => JSON.parse((await (await import("./values")).savedValue(pool, s.id, key)) ?? "[]");
  const orders = (s: Store) => saved(s, "seen-orders");
  const order = async (s: Store, id: number) => (await orders(s)).find((o) => o.id === id) as Any;
  const stock = async (s: Store) => (await saved(s, "seen-products"))[0].quantity as number;
  const used = async (s: Store) => (await saved(s, "seen-coupons"))[0].used as number;
  const rev = async (s: Store) => Number((await pool.query(`SELECT rev FROM store_rev WHERE account_id = $1`, [s.id])).rows[0]?.rev ?? 0);
  const history = async (s: Store) => (await pool.query(`SELECT order_no, source, from_value, to_value, actor FROM order_status_history WHERE account_id = $1 ORDER BY id`, [s.id])).rows;
  const steps = async (s: Store, id: number) => (await history(s)).filter((h) => h.order_no === id).map((h) => `${h.from_value}>${h.to_value}`);
  const refunds = async (s: Store) => (await pool.query(`SELECT order_no, source, amount, undone_at IS NOT NULL AS undone FROM order_refunds WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  const stockLines = async (s: Store) => (await pool.query(`SELECT product_id, size, colour, change, stock_after, reason, order_no FROM stock_history WHERE account_id = $1 ORDER BY id`, [s.id])).rows;
  const deletions = async (s: Store) => (await pool.query(`SELECT order_id, order_no, reason, deleted_by FROM order_deletions WHERE account_id = $1 ORDER BY order_id`, [s.id])).rows.map((r) => ({ ...r, order_id: Number(r.order_id) }));
  /* all that a change of an order may write */
  const everything = async (s: Store) => ({
    values: (await pool.query(`SELECT key, value FROM store_data WHERE account_id = $1 ORDER BY key`, [s.id])).rows,
    history: await history(s),
    refunds: await refunds(s),
    stock: await stockLines(s),
    deletions: await deletions(s),
    rev: await rev(s),
  });
  const forget = (s: Store) => pool.query(`DELETE FROM request_answers`).then(() => s);
  const diwan = (key: string, value: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const customerOrder = async (s: Store, qty = 1) => {
    const so = await import("../storeOrders");
    const r = await so.placeStoreOrder(s.slug, { lines: [{ id: 1, qty }], customer: { name: "Lina Test", phone: phone(), pay: "cash", fulfil: "pickup" }, lang: "en" });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { rows } = await pool.query(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id]);
    return { id: String(rows[0].id), number: ((r.body as Any).order as { number: number }).number };
  };
  /* what must hold whatever happened: the stock is what was there less what his orders hold, its history adds up to it,
     the uses are his live orders', and each order's last step is the stage it is at */
  async function sound(s: Store, start = 20) {
    const list = await orders(s);
    const held = list.filter((o) => o.channel === 1 && o.held).flatMap((o) => o.items as Any[]).filter((i) => i.id === 1).reduce((t, i) => t + (i.took ?? 0), 0);
    const theirs = (await pool.query(`SELECT items, stock_taken, status FROM store_orders WHERE account_id = $1`, [s.id])).rows.filter((o) => o.stock_taken && !["cancelled", "refunded"].includes(o.status)).flatMap((o) => o.items as Any[]).reduce((t, i) => t + (i.took ?? 0), 0);
    expect(await stock(s)).toBe(start - held - theirs);
    expect((await stockLines(s)).filter((m) => m.product_id === "1").reduce((t, m) => t + m.change, 0)).toBe(0 - held - theirs);
    expect(await used(s)).toBe(list.filter((o) => o.discounts?.includes("c1") && !["cancelled", "refunded"].includes(o.status)).length);
    for (const o of list) expect((await steps(s, o.id)).at(-1), `#${o.id}`).toMatch(new RegExp(`>${o.status}$`));
    const all = [...list.map((o) => o.id), ...(await pool.query(`SELECT number FROM store_orders WHERE account_id = $1`, [s.id])).rows.map((r) => r.number)];
    expect(new Set(all).size).toBe(all.length);
    for (const r of await refunds(s)) if (!r.undone) expect(list.find((o) => o.id === r.order_no)?.status).toBe("refunded");
  }

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(async () => {
    fail = lose = null;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('order_archive', 'reports_features', 'product_colours', 'payment_methods', 'dukkan_ship')`);
  });
  afterAll(() => pool?.end());

  /* ---------------- a new one ---------------- */

  it("one he adds: his saved prices, the next number, its first step, and no stock or use", async () => {
    const s = await store();
    const r = await add(s, { value: { lines: [{ id: 1, qty: 2 }, { id: 3, qty: 1 }, { id: 2, qty: 1, size: "M" }] }, expect: 31.75 });
    expect(r).toMatchObject({ status: 200, body: { result: "ok", rev: 1, data: { number: 1001 } } });
    expect(await order(s, 1001)).toMatchObject({ customer: "Ali Hasan", phone: "0791234567", total: 31.75, delivery: 2, channel: 0, status: "pending", items: [{ id: 1, qty: 2, price: 10, cost: 4, sku: "OUD" }, { id: 3, price: 2.25 }, { id: 2, size: "M", price: 7.5 }] });
    expect(await history(s)).toEqual([{ order_no: 1001, source: "hand", from_value: null, to_value: "pending", actor: "merchant" }]);
    expect([await stock(s), await used(s), await stockLines(s)]).toEqual([20, 0, []]);
    /* the shop's row follows after the commit */
    expect((await pool.query(`SELECT order_count, total_sales FROM shops WHERE account_id = $1`, [s.id])).rows[0]).toMatchObject({ order_count: 1 });
    expect((await add(s, { value: { customer: "A" } })).status).toBe(400);
    expect((await add(s, { expect: 21 })).body.result).toBe("changed");
    expect(await orders(s)).toHaveLength(1);
  }, 30_000);

  it("one form is one order: sent twice, sent again once its answer is forgotten, and with other words while it is new", async () => {
    const s = await store();
    const id = form();
    const key = `own-form-${id}`;
    const first = await add(s, { id, key });
    expect(await add(s, { id, key })).toEqual(first);
    await forget(s);
    expect((await add(s, { id, key })).body.data).toEqual({ number: 1001 });
    expect((await add(s, { id, value: { note: "Ring the bell", lines: [{ id: 1, qty: 3 }] }, expect: 32 })).body.data).toEqual({ number: 1001 });
    expect(await orders(s)).toMatchObject([{ id: 1001, note: "Ring the bell", total: 32 }]);
    expect(await steps(s, 1001)).toEqual(["null>pending"]);
    expect((await move(s, 1001, "pending", "processing")).status).toBe(200);
    expect(await add(s, { id })).toMatchObject({ status: 409, body: { result: "changed", items: { orders: [{ id: "1001", value: { status: "processing" } }] } } });
    /* the same words in another form are another order */
    expect(await numbered(add(s))).toBe(1002);
  });

  it("one from his preview counts its code once, takes no stock before he confirms it, and is the same when asked again", async () => {
    const s = await store();
    const id = form();
    const r = await preview(s, { id, ...PREVIEW_CODE });
    expect(r).toMatchObject({ status: 200, body: { data: { placed: { number: 1001, subtotal: 20, discount: 2, coupon: "TEN10", total: 18 } }, versions: { discounts: {}, orders: {} } } });
    await forget(s);
    expect((await preview(s, { id, ...PREVIEW_CODE })).body.data).toEqual(r.body.data);
    expect([await used(s), await stock(s), (await orders(s)).length, await rev(s)]).toEqual([1, 20, 1, 1]);
    expect(await preview(s, { value: { lines: [{ id: 1, qty: 21 }] }, expect: 210 })).toMatchObject({ status: 409, body: { result: "lines" } });
    expect(await preview(s, { value: { code: "WRONG" } })).toMatchObject({ status: 409, body: { result: "coupon" } });
    await sound(s);
  });

  it("his own courier delivers a preview order only once its proof is approved", async () => {
    const setup = { name: "x", pays: ["cash"], shipping: { mode: "own", phone: "790000001", fee: 2, cities: ["Amman"] } };
    const s = await store({ "seen-setup": setup });
    const value = { fulfil: "delivery", city: "Amman", address: "Street 5" };
    expect((await preview(s, { value, expect: 22 })).status).toBe(400);
    await pool.query(`INSERT INTO documents (account_id, kind, name, status) VALUES ($1, 'courier_proof', 'x', 'approved')`, [s.id]);
    expect(await preview(s, { value, expect: 22 })).toMatchObject({ status: 200, body: { data: { placed: { delivery: 2, total: 22 } } } });
    expect(await order(s, 1001)).toMatchObject({ fulfil: "delivery", city: "Amman" });
  });

  it("a preview order shown with free delivery is not placed with a fee to be confirmed, though the total is the same", async () => {
    const s = await store({ "seen-setup": { name: "x", pays: ["cash"], shipping: { mode: "own", phone: "790000001", cities: ["Amman"] } } });
    await pool.query(`INSERT INTO documents (account_id, kind, name, status) VALUES ($1, 'courier_proof', 'x', 'approved')`, [s.id]);
    const value = { fulfil: "delivery", city: "Amman", address: "Street 5" };
    expect(await preview(s, { value, feeOpen: false })).toMatchObject({ status: 409, body: { result: "delivery", ask: true } });
    expect(await orders(s)).toEqual([]);
    expect(await preview(s, { value, feeOpen: true })).toMatchObject({ status: 200, body: { data: { placed: { feeOpen: true, total: 20 } } } });
  });

  it("the same carts from his preview and from a customer say the same in Reports, the files and the closed month; a free delivery is a cost only with his own courier", async () => {
    const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
    const { buildFile, columnsOf } = await import("@/components/reportColumns");
    const { serverRows, localRows, handFactsOf } = await import("@/components/storeOrderRows");
    const { cleanOrder } = await import("@/components/records");
    const { storeInputs, closedMonths } = await import("../closedMonths");
    const { placeStoreOrder, setStoreOrderStatus } = await import("../storeOrders");
    const { GET } = await import("@/app/api/orders/route");
    const ship = SETTING_DEFAULTS.dukkan_ship;
    await diwan("dukkan_ship", { ...ship, price: 3, levels: { ...ship.levels, on: true, express: { ...ship.levels.express, on: true, price: 5, cities: null } }, rules: { ...ship.rules, ownSpeeds: true, ownMax: 3, freeChoice: true } });
    const options = [{ id: "ofast", name: { ar: "سريع جدًا", en: "Fast one" }, price: 7, time: { ar: "", en: "" }, on: true }];
    const own = { mode: "own", phone: "790000001", fee: 2, cities: ["Amman"], options, free: ["ofast"] };
    const free = { id: "cfree", type: 1, name: "Free ride", code: "", kind: "shipping", value: 0, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, dtype: "ship", method: "auto" };
    const month = monthOf(Date.now());
    const [year, mon] = month.split("-").map(Number);
    const TO = { fulfil: "delivery", city: "Amman", address: "Street 5" };
    type Cart = { value: Any; expect: number };
    /* what his store says of these carts, delivered */
    const said = async (shipping: object, coupons: object[], carts: Cart[], place: (s: Store, c: Cart) => Promise<void>) => {
      const s = await store({ "seen-setup": { name: "x", pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash"], shipping }, "seen-coupons": coupons });
      await pool.query(`INSERT INTO documents (account_id, kind, name, status) VALUES ($1, 'courier_proof', 'x', 'approved')`, [s.id]);
      for (const c of carts) await place(s, c);
      const got = await (await GET(req(s, "/api/orders?all=1", "GET"), {} as never)).json();
      const live = [...serverRows(got.orders), ...localRows((await orders(s)).map((o) => cleanOrder(o)).filter((o) => o !== null) as never, handFactsOf(got.handFacts), false)];
      const files = (list: unknown) =>
        (["en", "ar"] as const).flatMap((lang) =>
          [0, 1, 7].map((section) => buildFile(section, columnsOf(section).map((c) => c.id).filter((c) => c !== "placedAt"), { kind: "month", year, month: mon }, { lang, orders: list as never, products: [], visits: null, carts: null, now: new Date() }).rows),
        );
      const page = files(live);
      const closing = files((await storeInputs(s.id, pool as never)).orders);
      expect(closing).toEqual(page);
      const [closed] = [...(await closedMonths(s.id, [month], monthSpan(month).to + 3_600_000)).values()];
      const { sum, o } = closed.figures as Any;
      return { page, closed: { sum, o }, free: (sum as Any).figures.freeDelivery as number };
    };
    const asPreview = async (s: Store, c: Cart) => {
      const id = await numbered(preview(s, { value: { ...TO, ...c.value }, expect: c.expect }));
      for (const [from, to] of [["pending", "processing"], ["processing", "delivered"]]) expect((await move(s, id, from, to)).status).toBe(200);
    };
    const asCustomer = async (s: Store, c: Cart) => {
      const { lines, ...customer } = { ...CART, ...TO, ...c.value } as Any;
      const r = await placeStoreOrder(s.slug, { lines, customer, expect: c.expect, lang: "en" });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      const id = String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id])).rows[0].id);
      for (const to of ["processing", "delivered"]) expect(await setStoreOrderStatus(s.id, id, to)).toMatchObject({ result: "ok" });
    };
    const same = async (shipping: object, coupons: object[], carts: Cart[]) => {
      const mine = await said(shipping, coupons, carts, asPreview);
      expect(mine).toEqual(await said(shipping, coupons, carts, asCustomer));
      return mine;
    };
    const pickup = { value: { fulfil: "pickup", city: "", address: "" }, expect: 20 };
    expect((await same(own, [], [{ value: {}, expect: 22 }, { value: { speed: "ofast" }, expect: 27 }, pickup])).free).toBe(0);
    const his = await same(own, [free], [{ value: {}, expect: 20 }, { value: { speed: "ofast" }, expect: 20 }, pickup]);
    expect(his.free).toBe(9);
    expect(JSON.stringify(his.page)).toContain("Fast one");
    const seen = await same({ mode: "seen" }, [], [{ value: {}, expect: 23 }, { value: { speed: "express" }, expect: 25 }, pickup]);
    expect(JSON.stringify(seen.page)).toMatch(/Express.*سريع/);
    /* Bastah Ship never gets an order of his preview: no courier to pay */
    expect((await said({ mode: "seen" }, [free], [{ value: {}, expect: 20 }], asPreview)).free).toBe(0);
    expect((await said({ mode: "seen" }, [free], [{ value: {}, expect: 20 }], asCustomer)).free).toBe(3);
  }, 60_000);

  it("Diwan's tax rates and its colours switch count as they are now", async () => {
    const colours = [{ id: "a", ar: "أحمر", en: "Red", hex: "#FF0000", quantity: 4 }];
    const s = await store({ "seen-invoice": { taxOn: true, taxNumber: "12345678" }, "seen-products": [PRODUCTS[0], { id: 7, name: "Bag", price: 3, quantity: 4, kind: "standard", colours }] });
    expect(await numbered(add(s))).toBe(1001);
    expect(await order(s, 1001)).toMatchObject({ taxNumber: "12345678", items: [{ vatBp: 1600 }] });
    await diwan("product_colours", { on: false });
    expect(await numbered(preview(s, { value: { lines: [{ id: 7, qty: 2 }] }, expect: 6 }))).toBe(1002);
    expect((await move(s, 1002, "pending", "processing")).status).toBe(200);
    expect((await saved(s, "seen-products"))[1]).toMatchObject({ quantity: 4, colours });
  });

  it("a customer's order with a number higher than any he has moves his next one past it", async () => {
    const s = await store();
    const o = await customerOrder(s);
    await pool.query(`UPDATE store_orders SET number = 1700 WHERE id = $1`, [o.id]);
    expect([await numbered(add(s)), await numbered(preview(s))]).toEqual([1701, 1702]);
  });

  it("no number is ever given twice: his orders, his preview's and his customers' at the same moment", async () => {
    for (let k = 0; k < 6; k++) {
      const s = await store();
      const all = await Promise.all([numbered(add(s)), customerOrder(s).then((o) => o.number), numbered(preview(s)), customerOrder(s).then((o) => o.number), numbered(add(s))]);
      expect([...all].sort()).toEqual([1001, 1002, 1003, 1004, 1005]);
      /* the newest one deleted frees no number */
      const last = (await orders(s))[0].id as number;
      expect((await ask(s, "delete", last, { from: "pending", reason: "made by mistake" })).status).toBe(200);
      expect(await numbered(add(s))).toBe(1006);
      await sound(s);
    }
  }, 60_000);

  /* ---------------- a move ---------------- */

  it("each step with its stock, its use, its refund and its history, once, however many times it is sent", async () => {
    const s = await store();
    const id = await numbered(preview(s, PREVIEW_CODE));
    const path: [StatusKey, number, number, { amount: number; undone: boolean }[]][] = [
      ["processing", 18, 1, []],
      ["shipping", 18, 1, []],
      ["delivered", 18, 1, []],
      ["refunded", 20, 0, [{ amount: 18, undone: false }]],
      ["delivered", 18, 1, [{ amount: 18, undone: true }]],
      ["cancelled", 20, 0, [{ amount: 18, undone: true }]],
      ["pending", 20, 1, [{ amount: 18, undone: true }]],
    ];
    let from: string = "pending";
    for (const [i, [to, left, uses, back]] of path.entries()) {
      const key = `own-step-${s.id}-${i}`;
      const first = await move(s, id, from, to, key);
      expect(first, to).toMatchObject({ status: 200, body: { result: "ok", rev: i + 2, items: { orders: [{ id: String(id), value: { status: to } }] } } });
      expect(await move(s, id, from, to, key), to).toEqual(first);
      await forget(s);
      /* there already: done, and nothing moves */
      expect(await move(s, id, from, to, key), to).toMatchObject({ status: 200, body: { rev: i + 2 } });
      expect([await stock(s), await used(s)], to).toEqual([left, uses]);
      expect((await refunds(s)).map(({ amount, undone }) => ({ amount, undone })), to).toEqual(back);
      expect((await steps(s, id)).at(-1)).toBe(`${from}>${to}`);
      expect(await steps(s, id)).toHaveLength(i + 2);
      await sound(s);
      from = to;
    }
    /* his own saves say "edit", and so does this one */
    expect((await stockLines(s)).map((m) => [m.change, m.stock_after, m.reason, m.order_no])).toEqual([[-2, 18, "edit", null], [2, 20, "edit", null], [-2, 18, "edit", null], [2, 20, "edit", null]]);
  }, 30_000);

  it("whichever part can't be written, none of it is; the same press then does all of it once", async () => {
    const s = await store();
    const id = await numbered(preview(s, PREVIEW_CODE));
    await move(s, id, "pending", "processing");
    for (const [i, part] of [/INSERT INTO store_data/, /INSERT INTO order_status_history/, /INSERT INTO order_refunds/, /INSERT INTO stock_history/, /INSERT INTO store_rev/, /INSERT INTO request_answers/, /^COMMIT/].entries()) {
      const key = `own-part-${s.id}-${i}`;
      const before = await everything(s);
      fail = part;
      const r = await move(s, id, "processing", "refunded", key).catch(() => ({ status: 500 }));
      expect([r.status >= 500, fail], String(part)).toEqual([true, null]);
      expect(await everything(s), String(part)).toEqual(before);
      expect((await move(s, id, "processing", "refunded", key)).status, String(part)).toBe(200);
      expect([await stock(s), await used(s)]).toEqual([20, 0]);
      await sound(s);
      expect((await move(s, id, "refunded", "processing")).status).toBe(200);
      await sound(s);
    }
    /* kept, but its answer was lost on the way: asked again it is answered, not done again */
    lose = /^COMMIT/;
    const key = `own-lost-${s.id}`;
    expect((await move(s, id, "processing", "refunded", key)).status).toBeGreaterThanOrEqual(500);
    const kept = await everything(s);
    expect((await move(s, id, "processing", "refunded", key)).status).toBe(200);
    expect(await everything(s)).toEqual(kept);
    await sound(s);
  }, 60_000);

  it("too little stock moves nothing of that order, and says what is short", async () => {
    const s = await store();
    const [a, b] = [await numbered(preview(s, { value: { lines: [{ id: 1, qty: 15 }] }, expect: 150 })), await numbered(preview(s, { value: { lines: [{ id: 1, qty: 6 }], code: "TEN10" }, expect: 54 }))];
    const r = await ask(s, "move", "many", { moves: [{ id: a, from: "pending", to: "processing" }, { id: b, from: "pending", to: "processing" }] });
    expect(r).toMatchObject({ status: 200, body: { data: { short: { [b]: [{ name: "Oud" }] } } } });
    expect(JSON.stringify(r.body.outcomes)).toContain("no-stock");
    expect([(await order(s, a)).status, (await order(s, b)).status, await stock(s)]).toEqual(["processing", "pending", 5]);
    const before = await everything(s);
    expect(await move(s, b, "pending", "processing")).toMatchObject({ status: 409, body: { result: "no-stock", id: String(b), short: { [b]: [{ name: "Oud" }] } } });
    expect(await ask(s, "move", "many", { moves: [{ id: b, from: "pending", to: "processing" }, { id: a, from: "pending", to: "processing" }] })).toMatchObject({ status: 200 });
    /* none of many done: each its own reason, and the one changed elsewhere with its newer stage */
    expect(await ask(s, "move", "many", { moves: [{ id: b, from: "pending", to: "processing" }, { id: a, from: "pending", to: "shipping" }] })).toMatchObject({
      status: 409,
      body: { result: "changed", id: String(a), outcomes: { [a]: "changed", [b]: "no-stock" }, short: { [b]: [{ name: "Oud" }] }, items: { orders: [{ id: String(a), value: { status: "processing" } }] } },
    });
    expect(await everything(s)).toEqual(before);
    await sound(s);
  });

  it("many at once: one moved meanwhile stays, the others go on", async () => {
    const s = await store();
    const [a, b, c] = [await numbered(add(s)), await numbered(preview(s)), await numbered(add(s))];
    await move(s, b, "pending", "cancelled");
    const r = await ask(s, "move", "many", { moves: [a, b, c].map((id) => ({ id, from: "pending", to: "processing" })) });
    expect(r).toMatchObject({ status: 200, body: { result: "ok" } });
    expect(r.body.outcomes).toEqual({ changed: [String(b)] });
    expect((await orders(s)).map((o) => o.status).sort()).toEqual(["cancelled", "processing", "processing"]);
    await sound(s);
  });

  it("a hundred at once: each value written once, one number, and an answer that is kept", async () => {
    const list = Array.from({ length: 100 }, (_, i) => ({
      id: 2001 + i, customer: `Customer ${i}`, phone: "0791234567", total: 10, status: "pending", channel: 1, held: false, pay: "cash", created: Date.now() - i * 1000, note: "x".repeat(300),
      items: Array.from({ length: 5 }, (_, j) => ({ id: 100 + j, name: `Product with a rather long name ${j}`, qty: 1, price: 2 })),
    }));
    const products = Array.from({ length: 5 }, (_, j) => ({ id: 100 + j, name: `P${j}`, price: 2, quantity: 1000, kind: "standard" }));
    const s = await store({ "seen-orders": list, "seen-products": products });
    const moves = list.map((o) => ({ id: o.id, from: "pending", to: "processing" }));
    sent.length = 0;
    const key = `own-bulk-${s.id}`;
    const r = await ask(s, "move", "many", { moves }, key);
    expect(r).toMatchObject({ status: 200, body: { rev: 1 } });
    expect(JSON.stringify(r.body).length).toBeLessThan(64_000);
    expect(sent.filter((q) => /INSERT INTO store_data/.test(q))).toHaveLength(1);
    expect(sent.filter((q) => /INSERT INTO stock_history/.test(q))).toHaveLength(1);
    expect(await ask(s, "move", "many", { moves }, key)).toEqual(r);
    expect([(await saved(s, "seen-products")).map((p) => p.quantity), await rev(s), (await history(s)).length]).toEqual([[900, 900, 900, 900, 900], 1, 100]);
    expect((await ask(s, "move", "many", { moves: [...moves, { id: 9, from: "pending", to: "processing" }] })).status).toBe(400);
  }, 30_000);

  it("the longest orders there can be are answered, and the answer is kept", async () => {
    const long = (c: string, k: number) => c.repeat(k);
    const products = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: long("ن", 118) + (i % 10), nameEn: long("N", 119), price: 1, quantity: 900, kind: "clothing", sizes: Array.from({ length: 5 }, (_, k) => ({ name: long("s", 11) + k, quantity: 100 })), images: [`https://${long("a", 60)}.example/${long("b", 200)}/${i}.jpg`] }));
    const s = await store({ "seen-products": products });
    const { ORDER_LIMITS } = await import("@/components/safeOrder");
    const lines = products.flatMap((p) => p.sizes.map((z) => ({ id: p.id, qty: 1, size: z.name }))).slice(0, ORDER_LIMITS.lines);
    const id = form();
    const placed = await preview(s, { id, value: { lines }, expect: lines.length, key: `own-long-${id}` });
    expect(placed.status, JSON.stringify(placed.body).slice(0, 300)).toBe(200);
    expect(await preview(s, { id, value: { lines }, expect: lines.length, key: `own-long-${id}` })).toEqual(placed);
    /* a hundred orders whose sizes are gone: what could not go back to stock */
    const gone = Array.from({ length: 100 }, (_, i) => ({
      id: 3001 + i, customer: "C", phone: "0791234567", total: 9, status: "processing", channel: 1, held: true, pay: "cash", created: Date.now() - i,
      items: Array.from({ length: 50 }, (_, j) => ({ id: 2, name: long('"', 119), size: String(i * 50 + j).padStart(12, "-"), qty: 1, price: 2, took: 1 })),
    }));
    const t = await store({ "seen-orders": gone });
    const all = await ask(t, "move", "many", { moves: gone.map((o) => ({ id: o.id, from: "processing", to: "cancelled" })) }, `own-gone-${id}`);
    expect(all.status, JSON.stringify(all.body).slice(0, 300)).toBe(200);
    expect([all.body.data.notBack.length, all.body.data.notBack[0]]).toEqual([75, { name: long('"', 119), size: "-----------0", qty: 1 }]);
    expect((await move(s, 1001, "pending", "processing")).status).toBe(200);
    expect(await numbered(add(s, { value: { fee: "0", lines: products.flatMap((p) => p.sizes.map((z) => ({ id: p.id, qty: 1, size: z.name }))) }, expect: 300 }))).toBe(1002);
  }, 30_000);

  /* ---------------- at the same moment ---------------- */

  const statuses = (l: { status: number }[]) => l.map((x) => x.status).sort();
  it("two changes of one order: one is done, and its stock moves once", async () => {
    for (let k = 0; k < 6; k++) {
      const s = await store();
      const id = await numbered(preview(s, PREVIEW_CODE));
      expect(statuses(await Promise.all([move(s, id, "pending", "processing"), move(s, id, "pending", "cancelled"), move(s, id, "pending", "shipping")]))).toEqual([200, 409, 409]);
      await sound(s);
      const at = (await order(s, id)).status as string;
      if (at === "cancelled") continue;
      expect(statuses(await Promise.all([move(s, id, at, "refunded"), move(s, id, at, "delivered")]))).toEqual([200, 409]);
      await sound(s);
    }
  }, 60_000);

  it("his preview's order and a customer's for the last piece: one gets it", async () => {
    const so = await import("../storeOrders");
    for (let k = 0; k < 6; k++) {
      const s = await store({ "seen-products": [{ ...PRODUCTS[0], quantity: 1 }] });
      const mine = await numbered(preview(s, { value: { lines: [{ id: 1, qty: 1 }] }, expect: 10 }));
      const theirs = await customerOrder(s);
      const [a, b] = await Promise.all([move(s, mine, "pending", "processing"), so.setStoreOrderStatus(s.id, theirs.id, "processing", "pending")]);
      expect([a.status === 200, b.result === "ok"].filter(Boolean)).toHaveLength(1);
      expect(await stock(s)).toBe(0);
    }
  }, 60_000);

  it("a delete beside a move: never a deleted order that is at work", async () => {
    for (let k = 0; k < 6; k++) {
      const s = await store();
      const id = await numbered(preview(s, PREVIEW_CODE));
      const [a, b] = await Promise.all([ask(s, "delete", id, { from: "pending", reason: "made by mistake" }), move(s, id, "pending", "processing")]);
      expect(statuses([a, b])).toEqual([200, 409]);
      const o = await order(s, id);
      expect([!!o.deletedWhy, o.status, (await deletions(s)).length]).toEqual(a.status === 200 ? [true, "cancelled", 1] : [false, "processing", 0]);
      await sound(s);
    }
  }, 60_000);

  it("sent at once to two servers it is one order, and one move", async () => {
    const s = await store();
    const here = await route();
    vi.resetModules();
    const there = await route();
    expect(there.POST).not.toBe(here.POST);
    const both = (id: string | number, ops: object[], key: string) => Promise.all([post(s, "orders", id, ops, key, Promise.resolve(here)), post(s, "orders", id, ops, key, Promise.resolve(there))]);
    const id = form();
    const [a, b] = await both(id, [{ op: "preview", value: { ...CART, code: "TEN10" }, expect: 18 }], `own-two-${id}`);
    expect(a.status).toBe(200);
    expect(b).toEqual(a);
    const [c, d] = await both(1001, [{ op: "move", moves: [{ id: 1001, from: "pending", to: "processing" }] }], `own-two-m-${id}`);
    expect([c.status, d]).toEqual([200, c]);
    expect([await stock(s), (await orders(s)).length, await rev(s)]).toEqual([18, 1, 2]);
    await sound(s);
  }, 60_000);

  it("hundreds of steps in any order, each sent twice, some with their answer lost, beside customers' orders: stock, uses, refunds and history always agree", async () => {
    const so = await import("../storeOrders");
    let seed = 20261224;
    const pick = <T>(l: readonly T[]): T => l[(seed = (seed * 1103515245 + 12345) & 0x7fffffff) % l.length];
    const s = await store({ "seen-products": [{ ...PRODUCTS[0], quantity: 9 }] });
    const all = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"];
    const theirs: string[] = [];
    let [done, lost] = [0, 0];
    for (let i = 0; i < 150; i++) {
      const list = await orders(s);
      const o = list.length ? pick(list) : null;
      const what = o && list.length >= 6 ? pick(["move", "move", "move", "move", "delete", "undelete", "theirs", "bulk"]) : pick(["preview", "add", "theirs"]);
      const key = `own-many-${s.id}-${i}`;
      const id = form();
      const send = (): Promise<Answer> =>
        what === "preview" ? preview(s, { id, key, value: { code: "TEN10", lines: [{ id: 1, qty: 3 }] }, expect: 27 })
          : what === "add" ? add(s, { id, key })
            : what === "delete" ? ask(s, "delete", o?.id, { from: o?.status, reason: "made by mistake" }, key)
              : what === "undelete" ? ask(s, "undelete", o?.id, {}, key)
                : what === "bulk" ? ask(s, "move", "many", { moves: list.slice(0, 4).map((x) => ({ id: x.id, from: x.status, to })) }, key)
                  : move(s, o?.id, o?.status, to, key);
      const to = pick(all);
      if (what === "theirs") {
        if (theirs.length < 3) theirs.push((await customerOrder(s)).id);
        else await so.setStoreOrderStatus(s.id, pick(theirs), pick(all));
      } else {
        const drop = pick([true, false, false]);
        if (drop) lose = /^COMMIT/;
        const first = await send();
        lost += Number(drop && first.status >= 500);
        lose = null;
        const again = await send();
        expect([200, 409]).toContain(again.status);
        if (first.status < 500) expect(again).toEqual(first);
        done += Number(again.status === 200);
      }
      await sound(s, 9);
      expect(await stock(s)).toBeGreaterThanOrEqual(0);
    }
    expect([done > 80, lost > 10]).toEqual([true, true]);
  }, 120_000);

  /* ---------------- deleted ---------------- */

  it("deleted with its reason, undone, deleted again and put back: Bastah's record follows, and never the order's words", async () => {
    const s = await store();
    const id = await numbered(preview(s, PREVIEW_CODE));
    const gone = (reason: string, from = "pending") => ask(s, "delete", id, { from, reason });
    expect((await gone("no")).status).toBe(400);
    expect(await gone("customer refused it", "processing")).toMatchObject({ status: 409, body: { result: "changed" } });
    expect((await gone("customer refused it")).status).toBe(200);
    expect(await order(s, id)).toMatchObject({ status: "cancelled", deletedWhy: "customer refused it", deletedFrom: { status: "pending", held: false } });
    expect(await deletions(s)).toEqual([{ order_id: id, order_no: `#${id}`, reason: "customer refused it", deleted_by: s.email }]);
    expect((await pool.query(`SELECT reason FROM order_deletions WHERE account_id = $1`, [s.id])).rows).toHaveLength(1);
    await sound(s);
    /* twice: nothing moves again */
    const before = await everything(s);
    expect((await gone("another reason")).status).toBe(200);
    expect(await everything(s)).toEqual(before);

    expect((await ask(s, "undelete", id)).status).toBe(200);
    expect(await order(s, id)).toMatchObject({ status: "pending", held: false });
    expect([(await order(s, id)).deletedWhy, await deletions(s), await used(s)]).toEqual([undefined, [], 1]);
    await sound(s);

    await gone("a second reason");
    expect((await ask(s, "archive", id, { ids: [id], on: false })).status).toBe(200);
    /* it comes back as cancelled, and is an order again for Diwan */
    expect(await order(s, id)).toMatchObject({ status: "cancelled", boardAt: expect.any(Number) });
    expect(await deletions(s)).toEqual([]);
    /* the Undo still on another page can't bring it back to its stage, and says so */
    expect(await ask(s, "undelete", id)).toMatchObject({ status: 409, body: { result: "changed", items: { orders: [{ id: String(id), value: { status: "cancelled" } }] } } });
    expect((await order(s, id)).status).toBe("cancelled");
    expect(await steps(s, id)).toEqual(["null>pending", "pending>cancelled", "cancelled>pending", "pending>cancelled"]);
    await sound(s);
  });

  it("one that was ever a sale is never deleted, whatever its stage says now", async () => {
    const s = await store();
    const id = await numbered(add(s));
    await move(s, id, "pending", "delivered");
    await move(s, id, "delivered", "pending");
    /* the order alone looks new: its history knows */
    expect(await order(s, id)).toMatchObject({ status: "pending" });
    const before = await everything(s);
    expect(await ask(s, "delete", id, { from: "pending", reason: "made by mistake" })).toEqual({ status: 409, body: { result: "sold", id: String(id) } });
    /* its number written another way is no order's */
    for (const other of [`0${id}`, `+${id}`, `${id}.0`]) {
      expect((await post(s, "orders", encodeURIComponent(other), [{ op: "delete", id: other, from: "pending", reason: "made by mistake" }])).status, other).toBe(400);
      expect((await post(s, "orders", other, [{ op: "delete", from: "pending", reason: "made by mistake" }])).status, other).toBe(400);
    }
    expect(await everything(s)).toEqual(before);
  });

  it("a sale moved and deleted in one request is still a sale, also with no history of its own", async () => {
    const old = { id: 1500, customer: "Rana", phone: "0791234567", total: 5, status: "delivered", channel: 0, pay: "cash", created: Date.now(), doneAt: Date.now() };
    const s = await store({ "seen-orders": [old] });
    const before = await everything(s);
    const steps = [{ op: "move", moves: [{ id: 1500, from: "delivered", to: "cancelled" }] }, { op: "delete", from: "cancelled", reason: "made by mistake" }];
    expect(await post(s, "orders", 1500, steps)).toEqual({ status: 409, body: { result: "sold", id: "1500" } });
    expect(await everything(s)).toEqual(before);
  });

  it("a form sent again never rewrites an order that was a sale, nor the one his preview made", async () => {
    const s = await store();
    const [id, other] = [form(), form()];
    const words = { lines: [{ id: 1, qty: 1 }] };
    const a = await numbered(add(s, { id }));
    await move(s, a, "pending", "delivered");
    await move(s, a, "delivered", "pending");
    await numbered(preview(s, { id: other, ...PREVIEW_CODE }));
    const before = await everything(s);
    for (const [at, no] of [[id, a], [other, a + 1]] as const) expect(await add(s, { id: at, value: words, expect: 12 })).toMatchObject({ status: 409, body: { result: "changed", id: String(no) } });
    /* the same words: it is that order */
    expect(await numbered(add(s, { id }))).toBe(a);
    expect(await everything(s)).toEqual(before);
    await sound(s);
  });

  /* ---------------- the archive ---------------- */

  it("only delivered ones go to the archive, only while Diwan has it, and one there by its time comes back too", async () => {
    const day = 24 * 3_600_000;
    const old = { id: 1500, customer: "Rana", phone: "0791234567", total: 5, status: "delivered", channel: 0, pay: "cash", created: Date.now() - 5 * day, doneAt: Date.now() - 4 * day };
    const s = await store({ "seen-orders": [old] });
    const [a, b] = [await numbered(add(s)), await numbered(add(s))];
    await move(s, a, "pending", "delivered");
    const r = await ask(s, "archive", "many", { ids: [a, b], on: true });
    expect(r.status).toBe(200);
    expect([typeof (await order(s, a)).archived, (await order(s, b)).archived]).toEqual(["number", undefined]);
    expect((await ask(s, "archive", 1500, { ids: [1500], on: false })).status).toBe(200);
    expect(await order(s, 1500)).toMatchObject({ status: "delivered", boardAt: expect.any(Number) });
    await diwan("order_archive", { on: false, hours: 48 });
    expect(await ask(s, "archive", 1500, { ids: [1500], on: true })).toMatchObject({ status: 409, body: { result: "off" } });
    expect((await ask(s, "archive", a, { ids: [a], on: false })).status).toBe(200);
    expect((await order(s, a)).archived).toBeUndefined();
    expect(await steps(s, a)).toHaveLength(2);
  });

  /* ---------------- refused ---------------- */

  it("an account Diwan suspended changes nothing", async () => {
    const s = await store();
    const id = await numbered(add(s));
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
    const before = await everything(s);
    expect((await move(s, id, "pending", "processing")).status).toBeGreaterThanOrEqual(400);
    expect(await everything(s)).toEqual(before);
  });

  it("another store's order, and what a page may not say", async () => {
    const [s, other] = [await store(), await store()];
    const id = await numbered(add(s));
    const before = await everything(s);
    expect(await move(other, id, "pending", "processing")).toMatchObject({ status: 409, body: { result: "changed", items: { orders: [{ id: String(id), at: -1, value: null }] } } });
    for (const [op, at, parts] of [
      ["set", id, { was: { status: "pending" }, set: { status: "delivered" } }],
      ["remove", id, {}],
      ["add", form(), { value: { ...WORDS, status: "delivered" }, expect: 22 }],
      ["add", form(), { value: { ...WORDS, lines: [{ id: 1, qty: 2, price: 1 }] }, expect: 2 }],
      ["add", "1001", { value: WORDS, expect: 22 }],
      ["preview", form(), { value: { ...CART, channel: 0 }, expect: 20 }],
      ["move", id, { moves: [{ id, from: "pending", to: "paid" }] }],
      ["move", id, { moves: [{ id: id + 1, from: "pending", to: "processing" }] }],
      ["archive", id, { ids: Array.from({ length: 501 }, (_, i) => i + 1), on: true }],
    ] as [string, string | number, object][])
      expect((await ask(s, op, at, parts)).status, `${op} ${JSON.stringify(parts).slice(0, 80)}`).toBe(400);
    expect(await everything(s)).toEqual(before);
  });

  /* ---------------- a return's refund ---------------- */

  it("the last piece of an added order came back: refunded with the return, beside a move and a customer's order", async () => {
    const { refundOwnOrder } = await import("./ownOrders");
    const { shopLock } = await import("../storeOrders");
    const { saveLock } = await import("./values");
    const back = async (s: Store, id: number) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await shopLock(c, s.id);
        await saveLock(c, s.id);
        await refundOwnOrder(c, s.id, id);
        await c.query("COMMIT");
        return true;
      } catch {
        await c.query("ROLLBACK");
        return false;
      } finally {
        c.release();
      }
    };
    for (let k = 0; k < 4; k++) {
      const s = await store();
      const id = await numbered(add(s));
      await move(s, id, "pending", "delivered");
      const at = await rev(s);
      const [done, moved] = await Promise.all([back(s, id), move(s, id, "delivered", "cancelled"), customerOrder(s)]);
      expect([done, moved.status === 200].filter(Boolean)).toHaveLength(1);
      expect((await order(s, id)).status).toBe(done ? "refunded" : "cancelled");
      expect((await refunds(s)).length).toBe(done ? 1 : 0);
      /* his other pages hear of it */
      expect(await rev(s)).toBeGreaterThan(at);
      await sound(s);
    }
    const s = await store();
    const id = await numbered(preview(s));
    await move(s, id, "pending", "delivered");
    expect(await back(s, id)).toBe(false);
  }, 60_000);

  /* ---------------- the numbers ---------------- */

  it("history, refunds, stock, Reports, the closed month, the wallet and Diwan's row say the same of the same steps, to the fils", async () => {
    const s = await store();
    const go = async (r: Promise<Answer>) => {
      const x = await r;
      expect(x.status, JSON.stringify(x.body)).toBe(200);
      return x.body.data?.number ?? x.body.data?.placed?.number;
    };
    const a = await go(add(s, { value: { fee: "1.755", lines: [{ id: 1, qty: 3 }, { id: 3, qty: 1 }] }, expect: 34.005 }));
    const b = await go(preview(s, { value: { lines: [{ id: 2, qty: 2, size: "M" }, { id: 1, qty: 1 }], code: "TEN10" }, expect: 22.5 }));
    const c = await go(preview(s));
    const d = await go(add(s, { value: { way: "pickup", fee: undefined, city: undefined, address: undefined, pay: "cliq" }, expect: 20 }));
    const e = await go(preview(s, { value: { pay: "cliq" } }));
    const paths = [
      [a, "pending", "processing", "delivered", "refunded", "delivered"],
      [b, "pending", "processing", "shipping", "delivered", "refunded"],
      [c, "pending", "processing", "cancelled", "pending", "delivered"],
      [e, "pending", "delivered", "cancelled"],
    ] as [number, ...string[]][];
    for (const [id, ...path] of paths) for (let i = 1; i < path.length; i++) await go(move(s, id, path[i - 1], path[i]));
    await go(ask(s, "delete", d, { from: "pending", reason: "made by mistake" }));
    await go(ask(s, "undelete", d));
    await go(ask(s, "archive", a, { ids: [a], on: true }));

    for (const [id, ...path] of paths) expect(await steps(s, id)).toEqual(path.map((to, i) => `${i ? path[i - 1] : null}>${to}`));
    expect(await refunds(s)).toEqual([{ order_no: a, source: "hand", amount: 34.005, undone: true }, { order_no: b, source: "hand", amount: 22.5, undone: false }]);
    const { orderFactsFor, stockAt } = await import("../reportData");
    const { storeInputs, closedMonths } = await import("../closedMonths");
    const { walletOf } = await import("../wallet");
    const month = monthOf(Date.now());
    const facts = (await orderFactsFor(pool, s.id, [])).hand;
    expect([...facts.keys()].sort()).toEqual([a, b, c, d, e].sort());
    expect((await pool.query(`SELECT order_count, total_sales, product_count FROM shops WHERE account_id = $1`, [s.id])).rows[0]).toMatchObject({ order_count: 4, total_sales: "54.005", product_count: 3 });
    expect((await storeInputs(s.id, pool as never)).orders).toHaveLength(5);
    expect(await stockAt(pool as never, s.id, Date.now() + 1000)).toEqual({ 1: 18, 2: 8, 3: 4 });
    /* none of it is a customer's order on his store page */
    expect((await walletOf(s.id, "2026-01-01", "2030-01-01")).period.sales).toBe(0);
    const closed = [...(await closedMonths(s.id, [month], monthSpan(month).to + 3_600_000)).values()];
    expect(closed).toHaveLength(1);
    expect(closed[0]).toMatchObject({ figures: { sum: { figures: { orders: 3, gross: 77.25, discounts: 2.5, net: 74.75, delivery: 1.755, charged: 76.505, cogs: 24 }, refunds: { count: 1, amount: 22.5 } }, o: { all: 4, byStatus: { pending: 1, delivered: 2, refunded: 1 }, pickup: 3, online: 2, manual: 2 } } });
    await sound(s);
  }, 60_000);

  /* ---------------- his reports ---------------- */

  const REPORT = { name: "Month", section: 7, range: 2, format: 0, columns: ["number", "total"] };
  it("a report: made once, the newest fifty stay, an edit of it in its place", async () => {
    const s = await store({ "seen-reports": Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `R${i + 1}`, section: 0, range: 2, format: 0 })) });
    const id = form();
    const made = await post(s, "reports", id, [{ op: "add", value: REPORT }], `own-report-${id}`);
    expect(made).toMatchObject({ status: 200, body: { result: "ok", rev: 1 } });
    expect(await post(s, "reports", id, [{ op: "add", value: REPORT }], `own-report-${id}`)).toEqual(made);
    const list = await saved(s, "seen-reports");
    expect([list.length, list[0].name, list.at(-1)?.name]).toEqual([50, "Month", "R49"]);
    const at = list[0].id as number;
    expect(Math.abs(at - Date.now())).toBeLessThan(60_000);
    const period = { was: { range: 2, period: null }, set: { range: 3, period: { kind: "month", year: 2026, month: 11 } } };
    expect((await post(s, "reports", at, [{ op: "set", ...period }])).body.items.reports).toEqual([{ id: String(at), at: 0, value: { ...REPORT, id: at, range: 3, period: period.set.period } }]);
    expect((await post(s, "reports", at, [{ op: "set", was: { range: 2 }, set: { range: 4 } }])).status).toBe(400);
    /* one deleted meanwhile is said to be gone, so the page can send the edit as a new one */
    await post(s, "reports", at, [{ op: "remove" }]);
    expect(await post(s, "reports", at, [{ op: "set", was: { name: "Month" }, set: { name: "Mine" } }])).toMatchObject({ status: 409, body: { result: "changed", items: { reports: [{ at: -1, value: null }] } } });
  });

  it("a report is not kept while Diwan has report files off or his plan has none; one can still be deleted", async () => {
    const mine = { "seen-reports": [{ id: 5, name: "Mine", section: 0, range: 2, format: 0 }] };
    const no = { status: 409, body: { result: "off" } };
    for (const [s, off] of [[await store(mine), true], [await store(mine, "basic"), false]] as const) {
      if (off) await diwan("reports_features", { activity: true, files: false });
      else await pool.query(`DELETE FROM platform_settings WHERE key = 'reports_features'`);
      expect(await post(s, "reports", form(), [{ op: "add", value: REPORT }])).toEqual(no);
      expect(await post(s, "reports", 5, [{ op: "set", was: { name: "Mine" }, set: { name: "Other" } }])).toEqual(no);
      expect((await post(s, "reports", 5, [{ op: "remove" }])).status).toBe(200);
      expect(await post(s, "reports", 5, [{ op: "restore" }])).toEqual(no);
    }
  });

  it("holds one connection, and asks for no other while it has it", async () => {
    const s = await store();
    const connect = pool.connect.bind(pool) as (...a: unknown[]) => unknown;
    let [held, most, beside] = [0, 0, 0];
    const spy = vi.spyOn(pool, "connect").mockImplementation(((...a: unknown[]) => {
      /* (once it is kept, the shop's row and its log are written with others) */
      if (held && !sent.some((q) => /^COMMIT/.test(q))) beside++;
      if (a.length) return connect(...a);
      most = Math.max(most, ++held);
      return (connect() as Promise<pg.PoolClient>).then((c) => {
        const release = c.release.bind(c);
        c.release = (...x) => {
          held--;
          c.release = release;
          release(...x);
        };
        return c;
      });
    }) as never);
    try {
      const go = async (f: () => Promise<Answer>) => {
        await new Promise((done) => setTimeout(done, 100));
        sent.length = 0;
        const r = await f();
        expect(r.status, JSON.stringify(r.body)).toBe(200);
        await vi.waitFor(() => expect(held).toBe(0));
      };
      await go(() => add(s));
      await go(() => preview(s, PREVIEW_CODE));
      await go(() => move(s, 1002, "pending", "delivered"));
      await go(() => ask(s, "archive", 1002, { ids: [1002], on: true }));
      await go(() => ask(s, "delete", 1001, { from: "pending", reason: "made by mistake" }));
      await go(() => ask(s, "undelete", 1001));
      await go(() => post(s, "reports", form(), [{ op: "add", value: REPORT }]));
      expect([most, beside]).toEqual([1, 0]);
    } finally {
      spy.mockRestore();
    }
  });
});
