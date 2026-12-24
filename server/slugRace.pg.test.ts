/* Two stores choosing the same link in the same second, and order numbers past the column's range, on a real Postgres.
   It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_slugrace_test npx vitest run server/slugRace.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

describe.skipIf(!ok)("a store link two stores choose at once, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let other: pg.Client;
  let n = Date.now() % 1_000_000_000;
  const req = (path: string, method: string, body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.5.0.${++n % 250}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

  async function store(slug = "", live = false) {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`z${k}@example.test`, `+9628${k}`])).rows[0].id);
    const setup = { name: `Store ${k}`, slug, pickup: true, pays: ["cash"], done: [true, true, !!slug] };
    const data = { "seen-setup": setup, "seen-products": [{ id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard" }], ...(live ? { "seen-storefront": {} } : {}) };
    for (const [key, value] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await (await import("./shops")).syncShopLocked(id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/", "POST", {}), id);
    return { id, setup, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  type Store = Awaited<ReturnType<typeof store>>;
  const link = async (s: Store, was: string, slug: string) => {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(req("/api/store/change/setup/link", "POST", { do: [{ op: "link", kind: "setup", id: "link", was, slug }] }, s.cookie));
    return { status: r.status, result: ((await r.json()) as { result: string }).result };
  };
  const setupSlug = async (s: Store) => {
    const j = (await (await (await import("@/app/api/store/kinds/route")).GET(req("/api/store/kinds?of=setup", "GET", undefined, s.cookie))).json()) as { values: { setup: { slug: string } } };
    return j.values.setup.slug;
  };
  const rowSlug = async (s: Store) => (await pool.query(`SELECT slug FROM shops WHERE account_id = $1`, [s.id])).rows[0].slug as string | null;
  /* `loser` waits for its save lock while `winner` takes the link */
  async function lose(loser: Store, winner: Store, slug: string) {
    await other.query(`SELECT pg_advisory_lock${LOCK}`, [loser.id]);
    const late = link(loser, loser.setup.slug, slug);
    try {
      await vi.waitFor(async () => expect((await other.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND classid = 71004 AND objid = $1 AND NOT granted`, [loser.id])).rows[0].n).toBe(1), { timeout: 5_000 });
      expect(await link(winner, winner.setup.slug, slug)).toEqual({ status: 200, result: "ok" });
    } finally {
      await other.query(`SELECT pg_advisory_unlock${LOCK}`, [loser.id]);
    }
    return late;
  }

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    other = new pg.Client({ connectionString: url });
    await other.connect();
  }, 60_000);
  afterAll(async () => {
    await other?.end();
    await pool?.end();
  });

  it.each([["a new store", false], ["a live store", true]] as const)("a setup never names a link its row has not: %s that lost one keeps what it had, and can take another", async (_who, live) => {
    const old = live ? `old-${++n}` : "";
    const [a, b] = [await store(), await store(old, live)];
    const slug = `race-${++n}`;
    expect(await lose(b, a, slug)).toEqual({ status: 409, result: "slug-taken" });
    expect([await rowSlug(a), await setupSlug(a)]).toEqual([slug, slug]);
    expect([await rowSlug(b), await setupSlug(b)]).toEqual([old || null, old]);
    expect((await pool.query(`SELECT 1 FROM slug_holds WHERE account_id = $1`, [b.id])).rowCount).toBe(0);
    const { publicStore } = await import("./publicStore");
    if (live) expect(await publicStore(old)).toMatchObject({ status: "open", setup: { slug: old } });
    expect(await link(b, old, `${slug}-b`)).toEqual({ status: 200, result: "ok" });
    expect([await rowSlug(b), await setupSlug(b)]).toEqual([`${slug}-b`, `${slug}-b`]);
  }, 20_000);

  it("an order number no order can have is no order, never an error", async () => {
    const s = await store();
    const one = (await import("@/app/api/returns/order/route")).GET;
    const open = (await import("@/app/api/returns/route")).POST;
    const { GET: orders } = await import("@/app/api/orders/route");
    for (const number of [0, -1, 1e9, 2147483648, 99999999999, Number.MAX_SAFE_INTEGER]) {
      for (const source of ["store", "hand"]) {
        expect((await one(req(`/api/returns/order?source=${source}&number=${number}`, "GET", undefined, s.cookie), { params: Promise.resolve({}) })).status, `${source} ${number}`).toBe(404);
        expect((await open(req("/api/returns", "POST", { source, number, lines: [{ i: 0, q: 1 }], reason: "other" }, s.cookie), { params: Promise.resolve({}) })).status, `${source} ${number}`).toBe(404);
      }
      expect((await orders(req(`/api/orders?number=${number}`, "GET", undefined, s.cookie), { params: Promise.resolve({}) })).status).toBe(200);
    }
  }, 20_000);
});
