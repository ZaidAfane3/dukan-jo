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
  const put = async (s: Store, set: Record<string, unknown>, base?: Record<string, string>) => {
    const r = await (await import("@/app/api/store/route")).PUT(req("/api/store", "PUT", { set: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, JSON.stringify(v)])), remove: [], ...(base ? { base } : {}) }, s.cookie));
    return { status: r.status, body: (await r.json()) as { result: string; refused?: Record<string, unknown>; stale?: Record<string, unknown>; rewritten?: Record<string, string>; versions?: Record<string, string> } };
  };
  const get = async (s: Store) => (await (await import("@/app/api/store/route")).GET(req("/api/store?keys=seen-setup", "GET", undefined, s.cookie))).json() as Promise<{ data: Record<string, string>; versions: Record<string, string> }>;
  const rowSlug = async (s: Store) => (await pool.query(`SELECT slug FROM shops WHERE account_id = $1`, [s.id])).rows[0].slug as string | null;
  /* `loser` passes the link check, then waits for its save lock while `winner` takes the link */
  async function lose(loser: Store, winner: Store, slug: string, name: string) {
    await other.query(`SELECT pg_advisory_lock${LOCK}`, [loser.id]);
    const late = put(loser, { "seen-setup": { ...loser.setup, name, slug } });
    try {
      await vi.waitFor(async () => expect((await other.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND classid = 71004 AND objid = $1 AND NOT granted`, [loser.id])).rows[0].n).toBe(1), { timeout: 5_000 });
      expect((await put(winner, { "seen-setup": { ...winner.setup, slug } })).body).toMatchObject({ result: "ok" });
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

  it("a new store that lost it is told in the same save, keeps the rest, and its next save goes through", async () => {
    const [a, b] = [await store(), await store()];
    const slug = `race-${++n}`;
    const r = await lose(b, a, slug, "New name");
    expect(r.status).toBe(200);
    expect(r.body.refused).toEqual({ "seen-setup": { result: "slug-taken" } });
    const kept = await get(b);
    expect(JSON.parse(kept.data["seen-setup"])).toMatchObject({ name: "New name", slug: "" });
    expect(r.body.rewritten?.["seen-setup"]).toBe(kept.data["seen-setup"]);
    expect(r.body.versions?.["seen-setup"]).toBe(kept.versions["seen-setup"]);
    expect([await rowSlug(a), await rowSlug(b)]).toEqual([slug, null]);
    expect((await put(b, { "seen-setup": { ...b.setup, slug: `${slug}-b` } })).body.refused).toBeUndefined();
    expect(await rowSlug(b)).toBe(`${slug}-b`);
  }, 20_000);

  it("a live store that lost a new link keeps the one it had, open at it", async () => {
    const old = `old-${++n}`;
    const [a, b] = [await store(), await store(old, true)];
    const slug = `race-${++n}`;
    const r = await lose(b, a, slug, "Live");
    expect(r.body.refused).toEqual({ "seen-setup": { result: "slug-taken" } });
    expect(JSON.parse(r.body.rewritten!["seen-setup"])).toMatchObject({ name: "Live", slug: old });
    expect(await rowSlug(b)).toBe(old);
    expect((await pool.query(`SELECT 1 FROM slug_holds WHERE account_id = $1`, [b.id])).rowCount).toBe(0);
    const { publicStore } = await import("./publicStore");
    expect(await publicStore(old)).toMatchObject({ status: "open", setup: { name: "Live", slug: old } });
  }, 20_000);

  it.each<[string, Record<string, unknown>, Record<string, string> | undefined]>([
    ["his products", { "seen-products": [] }, undefined],
    ["his products and a setup from a tab left behind", { "seen-products": [], "seen-setup": { name: "Late", slug: "" } }, { "seen-setup": "old" }],
  ])("a setup already naming another store's link is put right by a save of %s", async (_what, set, base) => {
    const slug = `race-${++n}`;
    await store(slug);
    const b = await store();
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [b.id, JSON.stringify({ ...b.setup, slug })]);
    const r = await put(b, set, base);
    expect(r.body.stale).toBeUndefined();
    expect(r.body.refused).toEqual({ "seen-setup": { result: "slug-taken" } });
    const kept = await get(b);
    expect(JSON.parse(kept.data["seen-setup"]).slug).toBe("");
    expect(r.body.versions?.["seen-setup"]).toBe(kept.versions["seen-setup"]);
  }, 20_000);

  it("saved at the same moment, one store has it and every other one is told", async () => {
    for (let round = 0; round < 6; round++) {
      const all = await Promise.all(Array.from({ length: 4 }, () => store()));
      const slug = `many-${++n}`;
      const got = await Promise.all(all.map((s) => put(s, { "seen-setup": { ...s.setup, slug } })));
      const rows = await Promise.all(all.map(rowSlug));
      expect(rows.filter(Boolean)).toEqual([slug]);
      for (const [i, r] of got.entries()) {
        const told = r.body.result === "slug-taken" || !!r.body.refused?.["seen-setup"];
        expect(told).toBe(rows[i] === null);
        expect(JSON.parse((await get(all[i])).data["seen-setup"]).slug).toBe(rows[i] ?? "");
      }
    }
  }, 40_000);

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
