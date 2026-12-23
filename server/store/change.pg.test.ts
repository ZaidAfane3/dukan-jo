/* One change of a store at a time (server/store/change.ts), on a real Postgres. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_change_test npx vitest run server/store/change.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REQUEST_KEY } from "@/components/sendChange";

vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => false }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the next query whose words match fails */
let fail: RegExp | null = null;
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  if (!fail?.test(text)) return send.apply(this, a);
  fail = null;
  const done = a[a.length - 1];
  const e = new Error("forced");
  if (typeof done === "function") return void (done as (e: unknown) => void)(e);
  return Promise.reject(e);
};

describe.skipIf(!ok)("a change of a store on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; cookie: string };
  const SELLS = { name: "Test", pickup: true, pays: { cash: true } };

  async function store(data: Record<string, unknown> = { "seen-setup": SELLS, "seen-storefront": {} }): Promise<Store> {
    const k = ++n;
    const email = `c${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    for (const [key, value] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const req = (s: Store | null, path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s?.cookie ?? "", "content-type": "application/json", "x-forwarded-for": `10.5.0.${++n % 250}`, ...(s ? { "X-Dukkan-Account": encodeURIComponent(s.email) } : {}), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const change = async (s: Store | null, kind: string, was: object, set: object, headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(req(s, `/api/store/change/${kind}/main`, "POST", { do: [{ op: "set", kind, id: "main", was, set }] }, headers));
    return { status: r.status, body: await r.json() };
  };
  const put = async (s: Store, body: object) => {
    const { PUT } = await import("@/app/api/store/route");
    const r = await PUT(req(s, "/api/store", "PUT", body));
    return { status: r.status, body: await r.json() };
  };
  const kinds = async (s: Store, of: string) => (await (await import("@/app/api/store/kinds/route")).GET(req(s, `/api/store/kinds?of=${of}`, "GET"))).json();
  const kept = async (s: Store, key: string) => (await import("./values")).savedValue(pool, s.id, key);
  const paused = async (s: Store) => (await pool.query(`SELECT paused FROM shops WHERE account_id = $1`, [s.id])).rows[0]?.paused;

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(() => void (fail = null));
  afterAll(() => pool?.end());

  it("is kept, and read back with the number of the change", async () => {
    const s = await store();
    expect(await kinds(s, "goal,qr,nothing")).toEqual({ result: "ok", rev: 0, values: { goal: { amount: 0 }, qr: { logo: false, color: "ink" } } });
    expect(await change(s, "goal", { amount: 0 }, { amount: 2500 })).toEqual({ status: 200, body: { result: "ok", rev: 1, values: { goal: { amount: 2500 } } } });
    expect(await kept(s, "seen-goal")).toBe("2500");
    expect(await kinds(s, "goal")).toEqual({ result: "ok", rev: 1, values: { goal: { amount: 2500 } } });
    /* what he wants is there already: nothing to do, so no new number */
    expect((await change(s, "goal", { amount: 1 }, { amount: 2500 })).body.rev).toBe(1);
  });

  it("sent twice with one key, one after the other or both at once, is done once", async () => {
    const s = await store();
    const key = { [REQUEST_KEY]: "change-test-key-1" };
    const [a, b] = await Promise.all([change(s, "goal", { amount: 0 }, { amount: 10 }, key), change(s, "goal", { amount: 0 }, { amount: 10 }, key)]);
    expect(a).toEqual(b);
    /* changed since: the repeat still gets its own answer and does not put 10 back */
    await change(s, "goal", { amount: 10 }, { amount: 20 });
    expect(await change(s, "goal", { amount: 0 }, { amount: 10 }, key)).toEqual(a);
    expect(await kept(s, "seen-goal")).toBe("20");
  });

  it("whose answer can't be kept is not done", async () => {
    const s = await store();
    const key = { [REQUEST_KEY]: "change-test-key-2" };
    fail = /INSERT INTO request_answers/;
    await change(s, "goal", { amount: 0 }, { amount: 10 }, key).catch(() => null);
    expect(await kept(s, "seen-goal")).toBeNull();
    expect((await change(s, "goal", { amount: 0 }, { amount: 10 }, key)).status).toBe(200);
    expect(await kinds(s, "goal")).toMatchObject({ rev: 1, values: { goal: { amount: 10 } } });
  });

  it("of a field changed meanwhile is not done, and says what is there; another field is no conflict", async () => {
    const s = await store();
    await change(s, "goal", { amount: 0 }, { amount: 100 });
    expect(await change(s, "goal", { amount: 0 }, { amount: 50 })).toEqual({ status: 409, body: { result: "changed", kind: "goal", rev: 1, values: { goal: { amount: 100 } } } });
    const both = await Promise.all([change(s, "qr", { logo: false }, { logo: true }), change(s, "qr", { color: "ink" }, { color: "brand" })]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(JSON.parse((await kept(s, "seen-store-qr"))!)).toEqual({ logo: true, color: "brand" });
    /* two of the same field at once: one is done */
    const race = await Promise.all([1, 2, 3, 4].map((x) => change(s, "goal", { amount: 100 }, { amount: x })));
    expect(race.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
  });

  it("closes the store and opens it again, for Diwan too", async () => {
    const s = await store();
    expect((await change(s, "pause", { on: false }, { on: true })).body.values).toEqual({ pause: { on: true, ready: false } });
    expect(await paused(s)).toBe(true);
    expect((await change(s, "pause", { on: true }, { on: false })).status).toBe(200);
    expect(await paused(s)).toBe(false);
  });

  it("does not open a store that can't sell, and says what is missing", async () => {
    const s = await store({ "seen-setup": { name: "Test" }, "seen-storefront": {}, "seen-maintenance": { on: true, ready: true } });
    const r = await change(s, "pause", { on: true }, { on: false });
    expect(r).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["delivery"] } });
    expect((await kinds(s, "pause")).values.pause).toEqual({ on: true, ready: true });
  });

  it("the first design closes the store, and a store that can't sell keeps it back", async () => {
    const done = { ...SELLS, slug: `ch-${++n}`, done: [true, true, true, true, true, true] };
    const s = await store({ "seen-setup": done });
    const r = await put(s, { set: { "seen-storefront": "{}" } });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain("seen-maintenance");
    expect(await kinds(s, "pause")).toEqual({ result: "ok", rev: 1, values: { pause: { on: true, ready: true } } });
    const no = await store({ "seen-setup": { name: "Test" } });
    const back = await put(no, { set: { "seen-storefront": "{}" } });
    expect(back.status).toBe(409);
    expect(Object.keys(back.body.refused)).toEqual(["seen-storefront"]);
    expect(await kept(no, "seen-maintenance")).toBeNull();
  });

  it("is the only way in and out for its kinds", async () => {
    const s = await store();
    await change(s, "goal", { amount: 0 }, { amount: 5 });
    for (const k of ["seen-goal", "seen-maintenance", "seen-invoice", "seen-store-qr"]) {
      expect((await put(s, { set: { [k]: "1" } })).status).toBe(400);
      expect((await put(s, { remove: [k] })).status).toBe(400);
    }
    expect(await kept(s, "seen-goal")).toBe("5");
    const all = await (await (await import("@/app/api/store/route")).GET(req(s, "/api/store", "GET"))).json();
    expect(Object.keys(all.data).sort()).toEqual(["seen-setup", "seen-storefront"]);
  });

  it("is refused to anybody else, and when it is not a change", async () => {
    const s = await store();
    const other = await store();
    expect((await change(null, "goal", { amount: 0 }, { amount: 1 })).status).toBe(401);
    expect((await change({ ...s, email: other.email }, "goal", { amount: 0 }, { amount: 1 })).status).toBe(409);
    expect((await change(s, "goal", { amount: 0 }, { amount: 1 }, { origin: "http://elsewhere.test" })).status).toBe(403);
    expect((await change(s, "pause", { ready: false }, { ready: true })).status).toBe(400);
    expect((await change(s, "products", { a: 0 }, { a: 1 })).status).toBe(400);
    expect((await change(s, "goal", {}, { amount: 1 })).status).toBe(400);
    expect((await change(s, "invoice", { watermarkImage: null }, { watermarkImage: "data:image/png;base64,AAAA" })).body.result).toBe("picture");
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    expect((await POST(req(s, "/api/store/change/qr/main", "POST", { do: [{ op: "set", kind: "goal", id: "main", was: { amount: 0 }, set: { amount: 1 } }] }))).status).toBe(400);
    expect(await kept(s, "seen-goal")).toBeNull();
  });
});
