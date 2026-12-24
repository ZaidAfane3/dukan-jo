/* The shops row worked out again (server/shops.ts syncShopLocked) while another save runs, on a real Postgres. It writes
   rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a
   database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_shopsync_test npx vitest run server/shopSync.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false }));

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
const LOCK = `(71004, ($1::bigint % 2147483647)::int)`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* the next query whose words match is given to `then` first (held back, or failed), then sent */
let hook: { match: RegExp; then: () => Promise<void> } | null = null;
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  if (!hook?.match.test(text)) return send.apply(this, a);
  const { then } = hook;
  hook = null;
  const done = a[a.length - 1];
  const run = then().then(() => send.apply(this, a));
  if (typeof done === "function") return void run.catch((e) => (done as (e: unknown) => void)(e));
  return run;
};

describe.skipIf(!ok)("the shops row on a local Postgres", () => {
  let pool: import("pg").Pool;
  let other: pg.Client;
  let n = Date.now() % 1_000_000_000;
  const req = (path: string, method: string, body: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.4.0.${++n % 250}` }, body: JSON.stringify(body) });

  async function store() {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`y${k}@example.test`, `+9627${k}`])).rows[0].id);
    const slug = `sync-${k}`;
    const order = { id: 5001, customer: "H", phone: "0790000000", status: "delivered", channel: 0, pay: "cash", created: Date.now(), total: 20, items: [{ id: 1, name: "Oud", qty: 2, price: 10 }] };
    const data = { "seen-setup": { name: slug, slug, pickup: true, pays: { cash: true } }, "seen-products": [{ id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard" }], "seen-storefront": {}, "seen-orders": [order] };
    for (const [key, value] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await pool.query(`INSERT INTO order_status_history (account_id, order_no, source, from_value, to_value, actor) VALUES ($1, 5001, 'hand', 'processing', 'delivered', 'merchant')`, [id]);
    await (await import("./shops")).syncShopLocked(id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/", "POST", {}), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const row = async (id: string) => (await pool.query(`SELECT slug, paused, total_sales::float AS sales FROM shops WHERE account_id = $1`, [id])).rows[0];
  const locks = async () => (await other.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND classid = 71004`)).rows[0].n;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    other = new pg.Client({ connectionString: url });
    await other.connect();
  }, 60_000);
  beforeEach(() => void (hook = null));
  afterAll(async () => {
    await other?.end();
    await pool?.end();
  });

  it("a refund's slow sync never writes an older state over a save made meanwhile", async () => {
    const s = await store();
    const ret = String((await pool.query(`INSERT INTO order_returns (account_id, order_no, source, opened_by, status, lines, reason, received_at) VALUES ($1, 5001, 'hand', 'merchant', 'received', '[{"i":0,"q":1,"stock":false}]', 'damaged', now()) RETURNING id`, [s.id])).rows[0].id);
    let open = () => {};
    let reached = () => {};
    const gate = new Promise<void>((r) => (open = r));
    const there = new Promise<void>((r) => (reached = r));
    hook = { match: /INSERT INTO shops/, then: () => (reached(), gate) };
    const refund = (await import("./returns")).refundReturn(s.id, ret, { pay: "cash", amount: 10 });
    /* the refund's sync has read the store as open, and is about to write it */
    await Promise.race([there, refund.then((r) => Promise.reject(new Error(`no sync: ${r.result}`)))]);
    /* he closes the store meanwhile */
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const save = POST(req("/api/store/change/pause/main", "POST", { do: [{ op: "set", kind: "pause", id: "main", was: { on: false }, set: { on: true } }] }, s.cookie));
    await wait(800);
    open();
    expect((await refund).result).toBe("ok");
    expect((await save).status).toBe(200);
    expect(await row(s.id)).toEqual({ slug: s.slug, paused: true, sales: 10 });
    expect(await locks()).toBe(0);
  }, 20_000);

  it("many syncs of one store at once wait with one connection, so the rest of the site goes on", async () => {
    const s = await store();
    const { syncShopLocked } = await import("./shops");
    await other.query(`SELECT pg_advisory_lock${LOCK}`, [s.id]);
    const all = Promise.all(Array.from({ length: 30 }, () => syncShopLocked(s.id)));
    await wait(300);
    expect(pool.totalCount - pool.idleCount).toBe(1);
    expect(pool.waitingCount).toBe(0);
    await other.query(`SELECT pg_advisory_unlock${LOCK}`, [s.id]);
    expect(await all).toHaveLength(30);
    expect(await locks()).toBe(0);
  }, 20_000);

  it("an error inside, or at the unlock, leaves no lock behind and the next sync runs", async () => {
    const s = await store();
    const { syncShopLocked } = await import("./shops");
    const fail = async () => {
      throw new Error("forced");
    };
    for (const match of [/INSERT INTO shops/, /pg_advisory_lock\(71004/]) {
      hook = { match, then: fail };
      await expect(syncShopLocked(s.id)).rejects.toThrow("forced");
      await wait(100);
      expect(await locks()).toBe(0);
    }
    hook = { match: /pg_advisory_unlock\(71004/, then: fail };
    await expect(syncShopLocked(s.id)).resolves.toBeUndefined();
    await wait(100);
    expect(await locks()).toBe(0);
    await expect(syncShopLocked(s.id)).resolves.toBeUndefined();
  }, 20_000);
});
