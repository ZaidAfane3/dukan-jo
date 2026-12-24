/* Orders changed at the same moment, on a real Postgres: the last piece, the last use of a code, the free orders, two
   staff, a merchant and staff. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment (never read from .env.local) of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_races_test npx vitest run server/orderRaces.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Mail = { to: string; subject: string };
const mails = vi.hoisted(() => [] as unknown[]) as Mail[];
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: Mail) => void mails.push(e),
  sendEmailSoon: (e: Mail) => void mails.push(e),
  sendEmailBatch: async () => 200,
}));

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
/* each race is run this many times, each on a new store: who comes first differs */
const ROUNDS = 8;

describe.skipIf(!ok)("orders changed at the same moment", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let ship: typeof import("./shipOrders");
  let staff: import("./staff").Staff[];
  let n = Date.now() % 1_000_000_000;

  type Shop = { id: string; slug: string; email: string };
  const CODE = { id: "c1", type: 0, name: "Ten", code: "TEN10", kind: "percent", value: 10, limit: 1, used: 0, active: true, dtype: "order" };
  const NEXT = { id: "n1", type: 3, name: "Again", code: "AGAIN", kind: "percent", value: 20, limit: 0, used: 0, validDays: 30, active: true, dtype: "order" };
  async function store(o: { stock?: number; coupons?: unknown[]; plan?: string | null } = {}): Promise<Shop> {
    const k = ++n;
    const email = `m${k}@example.test`;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `race-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3) ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = $3`, [id, slug, o.plan === undefined ? "pro" : o.plan]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash", "cliq", "card"] };
    const products = [
      { id: 1, name: "Oud", price: 10, quantity: o.stock ?? 1, kind: "standard" },
      { id: 2, name: "Shirt", price: 7.5, kind: "clothing", sizes: [{ name: "M", quantity: o.stock ?? 1 }, { name: "L", quantity: 5 }], quantity: 5 + (o.stock ?? 1) },
    ];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}], ["seen-coupons", o.coupons ?? []]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug, email };
  }
  type Placing = { qty?: number; line?: Record<string, unknown>; pay?: string; coupon?: string; attempt?: string; phone?: string; deliver?: boolean };
  const newPhone = () => `079${1_000_000 + (++n * 7919) % 8_999_999}`;
  const place = (s: Shop, o: Placing = {}) =>
    so.placeStoreOrder(s.slug, {
      lines: [{ id: 1, qty: o.qty ?? 1, ...o.line }],
      customer: { name: "Sara Test", phone: o.phone ?? newPhone(), pay: o.pay ?? "cash", ...(o.deliver ? { fulfil: "delivery", city: "Amman", address: "Street 5" } : { fulfil: "pickup" }) },
      lang: "en",
      ...(o.coupon ? { coupon: o.coupon } : {}),
      ...(o.attempt ? { attempt: o.attempt } : {}),
    });
  type Row = { id: string; number: number; status: string; payment_status: string; stock_taken: boolean; ship_state: string; items: { id: number; qty: number; price: number; took?: number; size?: string }[]; subtotal: string; discount: string; delivery_fee: string; total: string; coupon: string | null };
  const orders = async (s: Shop): Promise<Row[]> => (await pool.query(`SELECT * FROM store_orders WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => ({ ...r, id: String(r.id) }));
  async function placed(s: Shop, o: Placing = {}): Promise<Row> {
    const r = await place(s, o);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return (await orders(s)).at(-1) as Row;
  }
  const saved = async (s: Shop, key: string) => JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [s.id, key])).rows[0].value) as Record<string, any>[];
  const stock = async (s: Shop) => (await saved(s, "seen-products"))[0].quantity as number;
  const used = async (s: Shop) => (await saved(s, "seen-coupons"))[0].used as number;
  const bell = async (s: Shop, kind: string) => (await pool.query(`SELECT params FROM notifications WHERE account_id = $1 AND kind = $2 ORDER BY id`, [s.id, kind])).rows.map((r) => r.params);
  const set = (s: Shop, o: Row, to: string, from?: string) => so.setStoreOrderStatus(s.id, o.id, to, from);
  const mark = (o: Row, body: Record<string, unknown>, who = 0) =>
    ship.markShipOrder(new NextRequest(`http://${HOST}/x`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, "x-forwarded-for": "10.8.0.1" } }), staff[who], o.id, body);
  const results = (l: { result: string }[]) => l.map((x) => x.result).sort();
  const soon = () => new Promise((r) => setTimeout(r, 150));

  /* what must hold whatever happened: the stock is what was there less what orders hold now, its history adds up to it,
     and every total is its own sum */
  async function sound(s: Shop, start: number) {
    const list = await orders(s);
    const holds = (o: Row) => o.stock_taken && !["cancelled", "refunded"].includes(o.status);
    const taken = (id: number) => list.filter(holds).flatMap((o) => o.items).filter((it) => it.id === id).reduce((t, it) => t + (it.took ?? 0), 0);
    const [oud, shirt] = await saved(s, "seen-products");
    expect(oud.quantity).toBe(start - taken(1));
    expect(shirt.sizes[0].quantity).toBe(start - taken(2));
    expect(shirt.quantity).toBe(5 + start - taken(2));
    const moved = await pool.query(`SELECT COALESCE(sum(change) FILTER (WHERE product_id = 1), 0)::int AS a, COALESCE(sum(change) FILTER (WHERE product_id = 2), 0)::int AS b FROM stock_history WHERE account_id = $1`, [s.id]);
    expect(moved.rows[0]).toEqual({ a: 0 - taken(1), b: 0 - taken(2) });
    expect(oud.soldOnline?.[""] ?? 0).toBe(taken(1));
    expect(new Set(list.map((o) => o.number)).size).toBe(list.length);
    for (const o of list) {
      const sub = o.items.reduce((t, it) => t + it.qty * it.price, 0);
      expect(Number(o.subtotal)).toBeCloseTo(sub, 3);
      expect(Number(o.total)).toBeCloseTo(sub - Number(o.discount) + Number(o.delivery_fee), 3);
    }
    const uses = (await saved(s, "seen-coupons"))[0];
    if (uses?.id === "c1") expect(uses.used).toBe(list.filter((o) => o.coupon === "TEN10" && !["cancelled", "refunded"].includes(o.status)).length);
    return list;
  }
  const rounds = async (run: (k: number) => Promise<void>) => {
    for (let k = 0; k < ROUNDS; k++) await run(k);
  };

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    [so, ship] = [await import("./storeOrders"), await import("./shipOrders")];
    staff = [];
    for (const name of ["Lina", "Omar"]) {
      const email = `${name}${++n}@example.test`;
      const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, $2, 'owner', 'none') RETURNING id`, [email, name]);
      staff.push({ id: String(rows[0].id), email, name, role: "owner" });
    }
  }, 60_000);
  afterAll(async () => void (await soon(), await pool?.end()));

  /* ---------- the last piece ---------- */

  it("two orders for the last piece, confirmed together: one gets it", () => rounds(async (k) => {
    const s = await store();
    const line = k % 2 ? { id: 2, size: "M" } : undefined;
    const [a, b] = [await placed(s, { line }), await placed(s, { line })];
    expect(results(await Promise.all([set(s, a, "processing", "pending"), set(s, b, "processing", "pending")]))).toEqual(["no-stock", "ok"]);
    expect((await sound(s, 1)).filter((o) => o.status === "processing")).toHaveLength(1);
  }), 60_000);

  it("one order confirmed, paid or cancelled several times together: its stock moves once", () => rounds(async () => {
    const s = await store({ stock: 5, coupons: [{ ...CODE, limit: 0 }] });
    const a = await placed(s, { qty: 2, coupon: "TEN10" });
    expect(results(await Promise.all([1, 2, 3].map(() => set(s, a, "processing", "pending"))))).toEqual(["changed", "changed", "ok"]);
    expect(await stock(s)).toBe(3);
    await Promise.all([set(s, a, "cancelled"), set(s, a, "refunded"), set(s, a, "cancelled")]);
    expect(await stock(s)).toBe(5);
    expect(await used(s)).toBe(0);
    const c = await placed(s, { qty: 2, pay: "cliq" });
    const paid = await Promise.all([1, 2, 3].map(() => so.confirmStoreOrderPayment(s.id, c.id)));
    expect(paid.map((r) => r.result === "ok" && r.moved).filter(Boolean)).toHaveLength(1);
    expect(await stock(s)).toBe(3);
    await sound(s, 5);
  }), 60_000);

  it("the last piece given back by a cancel while another order asks for it", () => rounds(async () => {
    const s = await store();
    const [a, b] = [await placed(s), await placed(s)];
    await set(s, a, "processing");
    const [, second] = await Promise.all([set(s, a, "cancelled"), set(s, b, "processing")]);
    expect(await stock(s)).toBe(second.result === "ok" ? 0 : 1);
    await sound(s, 1);
  }), 60_000);

  it("a payment confirmed while the order is cancelled: never both a sale and stock back", () => rounds(async () => {
    const s = await store();
    const a = await placed(s, { pay: "cliq" });
    await Promise.all([so.confirmStoreOrderPayment(s.id, a.id), set(s, a, "cancelled")]);
    expect((await sound(s, 1))[0].status).toBe("cancelled");
    expect(await stock(s)).toBe(1);
  }), 60_000);

  /* ---------- placing ---------- */

  it("one checkout sent many times together is one order", () => rounds(async () => {
    const s = await store({ stock: 9, coupons: [CODE] });
    const attempt = `race-attempt-${++n}-abcdefgh`;
    const phone = newPhone();
    const r = await Promise.all(Array.from({ length: 6 }, () => place(s, { attempt, phone, coupon: "TEN10" })));
    expect(r.map((x) => x.status)).toEqual(Array(6).fill(200));
    expect(await sound(s, 9)).toHaveLength(1);
    expect(await bell(s, "orderPlaced")).toHaveLength(1);
  }), 60_000);

  it("the last use of a code: one order gets it, and a cancel gives it to one more", () => rounds(async () => {
    const s = await store({ stock: 50, coupons: [CODE] });
    const first = await Promise.all(Array.from({ length: 6 }, () => place(s, { coupon: "TEN10" })));
    expect(first.filter((r) => r.status === 200)).toHaveLength(1);
    const [a] = await sound(s, 50);
    expect(Number(a.discount)).toBe(1);
    await Promise.all([set(s, a, "cancelled"), place(s, { coupon: "TEN10" }), place(s, { coupon: "TEN10" })]);
    await sound(s, 50);
    expect(await used(s)).toBeLessThanOrEqual(1);
  }), 60_000);

  it("a customer's next-order code in two baskets together: used once", () => rounds(async () => {
    const s = await store({ stock: 50, coupons: [NEXT] });
    const phone = newPhone();
    const a = await placed(s, { phone });
    await Promise.all([set(s, a, "delivered"), set(s, a, "delivered")]);
    const codes = await pool.query(`SELECT code FROM store_next_codes WHERE account_id = $1`, [s.id]);
    expect(codes.rows).toHaveLength(1);
    const coupon = codes.rows[0].code as string;
    const r = await Promise.all([1, 2, 3].map(() => place(s, { phone, coupon })));
    expect(r.filter((x) => x.status === 200)).toHaveLength(1);
    const b = (await orders(s)).at(-1) as Row;
    expect(Number(b.discount)).toBe(2);
    /* cancelled twice together, it is his again, once */
    await Promise.all([set(s, b, "cancelled"), set(s, b, "refunded")]);
    const again = await Promise.all([1, 2].map(() => place(s, { phone, coupon })));
    expect(again.filter((x) => x.status === 200)).toHaveLength(1);
  }), 60_000);

  /* ---------- the free orders ---------- */

  it("the last free order among many together: its time and its notice once, then all refused when the days end", async () => {
    const s = await store({ stock: 99, plan: null });
    const first = await Promise.all(Array.from({ length: 4 }, () => place(s)));
    expect(first.every((r) => r.status === 200)).toBe(true);
    expect(await bell(s, "freeUsed")).toHaveLength(0);
    const more = await Promise.all(Array.from({ length: 20 }, () => place(s)));
    expect(more.every((r) => r.status === 200)).toBe(true);
    expect(await bell(s, "freeUsed")).toHaveLength(1);
    await soon();
    expect(mails.filter((m) => m.to === s.email && m.subject.includes("المجانية"))).toHaveLength(1);
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '4 days' WHERE account_id = $1`, [s.id]);
    const late = await Promise.all(Array.from({ length: 5 }, () => place(s)));
    expect(late.map((r) => r.body.result)).toEqual(Array(5).fill("orders-paused"));
    expect(await sound(s, 99)).toHaveLength(24);
  }, 60_000);

  it("the last free order paid twice while cash orders come: told once", () => rounds(async () => {
    const s = await store({ stock: 99, plan: null });
    for (let k = 0; k < 4; k++) await placed(s);
    const c = await placed(s, { pay: "cliq" });
    expect(await bell(s, "freeUsed")).toHaveLength(0);
    await Promise.all([so.confirmStoreOrderPayment(s.id, c.id), so.confirmStoreOrderPayment(s.id, c.id), place(s), place(s)]);
    expect(await bell(s, "freeUsed")).toHaveLength(1);
  }), 60_000);

  /* ---------- Bastah Ship ---------- */

  it("two staff mark one order: the merchant is told once, and again only for something new", () => rounds(async () => {
    const s = await store({ stock: 5, coupons: [NEXT] });
    const a = await placed(s, { deliver: true });
    const told = async () => (await bell(s, "shipFailed")).length;
    await soon();
    /* after the new order's own email */
    const before = mails.filter((m) => m.to === s.email).length;
    const emails = () => mails.filter((m) => m.to === s.email).length - before;
    /* as staff type it: spaces around it, and longer than what is kept */
    const why = `  لم يرد على الهاتف  ${"x".repeat(400)}`;
    expect(await Promise.all([mark(a, { state: "failed", note: why }), mark(a, { state: "failed", note: why }, 1)])).toEqual(["ok", "ok"]);
    await soon();
    expect(await told()).toBe(1);
    expect(emails()).toBe(1);
    await mark(a, { state: "failed", note: why });
    await soon();
    expect([await told(), emails()]).toEqual([1, 1]);
    await mark(a, { state: "failed", note: "wrong address" }, 1);
    await soon();
    expect([await told(), emails()]).toEqual([2, 2]);
    /* undone, then failed again for the same reason: a new try that failed */
    await mark(a, { state: "waiting" });
    await mark(a, { state: "failed", note: "wrong address" });
    expect(await told()).toBe(3);
    await Promise.all([mark(a, { state: "delivered" }), mark(a, { state: "delivered" }, 1)]);
    expect(await bell(s, "shipDelivered")).toHaveLength(1);
    expect((await pool.query(`SELECT 1 FROM store_next_codes WHERE account_id = $1`, [s.id])).rows).toHaveLength(1);
    expect(await sound(s, 5)).toMatchObject([{ status: "delivered", payment_status: "paid", ship_state: "delivered" }]);
    expect(await stock(s)).toBe(4);
  }), 60_000);

  it("staff mark it delivered while the merchant confirms, is paid or cancels", () => rounds(async (k) => {
    const s = await store({ stock: 3 });
    const pay = k % 2 ? "cliq" : "cash";
    const a = await placed(s, { deliver: true, pay });
    await Promise.all([mark(a, { state: "delivered" }), pay === "cliq" ? so.confirmStoreOrderPayment(s.id, a.id) : set(s, a, "processing", "pending")]);
    expect((await sound(s, 3))[0].stock_taken).toBe(true);
    expect(await stock(s)).toBe(2);
    const b = await placed(s, { deliver: true, pay });
    const [m] = await Promise.all([mark(b, { state: "delivered" }), set(s, b, "cancelled")]);
    expect(["ok", "cancelled"]).toContain(m);
    expect((await sound(s, 3))[1].status).toBe("cancelled");
    expect(await stock(s)).toBe(2);
  }), 60_000);

  /* ---------- a rush on one store ---------- */

  it("sixty shoppers of one store at once: every order gets in, and another store's reads don't wait for them", async () => {
    const s = await store({ stock: 60, coupons: [] });
    const quiet = await store();
    let busy = true;
    let mostHeld = 0;
    let slowest = 0;
    let reads = 0;
    const other = (async () => {
      while (busy) {
        const began = performance.now();
        await pool.query(`SELECT key FROM store_data WHERE account_id = $1`, [quiet.id]);
        slowest = Math.max(slowest, performance.now() - began);
        /* (the store's requests waiting for or holding its lock) */
        mostHeld = Math.max(mostHeld, Number((await pool.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND classid = 71002 AND objid = $1::bigint % 2147483647`, [s.id])).rows[0].n));
        reads++;
      }
    })();
    const began = performance.now();
    const got = await Promise.all(Array.from({ length: 60 }, () => place(s)));
    const whole = performance.now() - began;
    busy = false;
    await other;
    expect(got.map((r) => r.status)).toEqual(Array(60).fill(200));
    expect(await sound(s, 60)).toHaveLength(60);
    expect(mostHeld).toBeLessThanOrEqual((await import("./storeLine")).STORE_AT_ONCE);
    expect(reads).toBeGreaterThan(20);
    expect(slowest).toBeLessThan(whole / 4);
  }, 60_000);

  /* ---------- everything at once ---------- */

  it("many changes of many orders together: the stock, the uses and the totals still add up", async () => {
    const s = await store({ stock: 6, coupons: [{ ...CODE, limit: 5 }] });
    let seed = 7;
    const pick = <T,>(l: readonly T[]): T => l[Math.floor((seed = (seed * 16807) % 2147483647) / 1000) % l.length];
    for (let wave = 0; wave < 12; wave++) {
      const list = await orders(s);
      const jobs: Promise<unknown>[] = [];
      for (let k = 0; k < 4; k++) jobs.push(place(s, { qty: pick([1, 2]), pay: pick(["cash", "cliq"]), deliver: pick([true, false]), ...(pick([0, 1]) ? { coupon: "TEN10" } : {}), ...(pick([0, 1]) ? { line: { id: 2, size: "M" } } : {}) }));
      if (list.length)
        for (let k = 0; k < 20; k++) {
          const o = pick(list);
          const what = pick([0, 1, 2, 3, 4]);
          jobs.push(what === 0 ? so.confirmStoreOrderPayment(s.id, o.id) : what === 1 ? mark(o, pick([{ state: "delivered" }, { state: "waiting" }, { state: "failed", note: "no answer" }]), k % 2) : set(s, o, pick(["pending", "processing", "shipping", "delivered", "cancelled", "refunded"])));
        }
      await Promise.all(jobs);
      await sound(s, 6);
    }
    expect(await stock(s)).toBeGreaterThanOrEqual(0);
    expect(await used(s)).toBeLessThanOrEqual(30);
  }, 120_000);
});
