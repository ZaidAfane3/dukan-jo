/* One change of a store at a time (server/store/change.ts), on a real Postgres. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_change_test npx vitest run server/store/change.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REQUEST_KEY } from "@/components/sendChange";

/* the emails the server would send, once a test switches them on */
const mail = vi.hoisted(() => ({ on: false, sent: [] as { to: string; subject: string }[] }));
vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => mail.on, sendEmail: async (m: { to: string; subject: string }) => void mail.sent.push(m), sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the next query whose words match fails */
let fail: RegExp | null = null;
/* the next one whose words match is done, but its answer is lost on the way back */
let lose: RegExp | null = null;
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  if (lose?.test(text)) {
    lose = null;
    return (send.apply(this, a) as Promise<unknown>).then(() => Promise.reject(new Error("lost")));
  }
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
  const one = (kind: string, was: object, set: object) => ({ op: "set", kind, id: "main", was, set });
  const route = () => import("@/app/api/store/change/[kind]/[id]/route");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;
  /* an answer without what each one has: `raw` gives it whole */
  const bare = ({ now: _n, versions: _v, same: _s, ...body }: Body) => body as Body;
  const raw = async (s: Store | null, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = body === undefined ? await (await import("@/app/api/store/kinds/route")).GET(req(s, `/api/store/kinds?${path}`, "GET", undefined, headers)) : await (await route()).POST(req(s, `/api/store/change/${path}`, "POST", { do: body }, headers));
    return { status: r.status, body: (await r.json()) as Body };
  };
  /* `body` sent as it is to the address of a kind */
  const post = async (s: Store | null, kind: string, body: unknown, headers: Record<string, string> = {}, via = route()) => {
    const r = await (await via).POST(req(s, `/api/store/change/${kind}/main`, "POST", body, headers));
    return { status: r.status, body: bare(await r.json()) };
  };
  const change = (s: Store | null, kind: string, was: object, set: object, headers: Record<string, string> = {}) => post(s, kind, { do: [one(kind, was, set)] }, headers);
  const put = async (s: Store, body: object) => {
    const { PUT } = await import("@/app/api/store/route");
    const r = await PUT(req(s, "/api/store", "PUT", body));
    return { status: r.status, body: await r.json() };
  };
  const kinds = async (s: Store, of: string) => bare((await raw(s, `of=${of}`)).body);
  const kept = async (s: Store, key: string) => (await import("./values")).savedValue(pool, s.id, key);
  const rev = async (s: Store) => (await kinds(s, "goal")).rev as number;
  const diwan = (key: string, value: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const paused = async (s: Store) => (await pool.query(`SELECT paused FROM shops WHERE account_id = $1`, [s.id])).rows[0]?.paused;

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(async () => {
    fail = lose = null;
    mail.on = false;
    mail.sent.length = 0;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('store_qr', 'invoice_marks')`);
  });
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
    expect(JSON.parse(String(await kept(s, "seen-store-qr")))).toEqual({ logo: true, color: "brand" });
    /* two of the same field at once: one is done */
    const race = await Promise.all([1, 2, 3, 4].map((x) => change(s, "goal", { amount: 100 }, { amount: x })));
    expect(race.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
  });

  it("of several, met by a newer value, says what is saved, not what it would have made of it", async () => {
    const s = await store();
    await change(s, "goal", { amount: 0 }, { amount: 1 });
    const r = await post(s, "goal", { do: [one("goal", { amount: 1 }, { amount: 5 }), one("goal", { amount: 1 }, { amount: 6 })] });
    expect(r).toEqual({ status: 409, body: { result: "changed", kind: "goal", rev: 1, values: { goal: { amount: 1 } } } });
    expect(await kept(s, "seen-goal")).toBe("1");
  });

  it("to what is no value for its field is refused, and what is saved stays", async () => {
    const s = await store();
    await change(s, "goal", { amount: 0 }, { amount: 100 });
    for (const bad of ["abc", -5, 1e12, []]) expect(await change(s, "goal", { amount: 100 }, { amount: bad })).toEqual({ status: 400, body: { result: "invalid" } });
    expect(await kept(s, "seen-goal")).toBe("100");
    expect((await change(s, "goal", { amount: 100 }, { amount: "" })).body.values).toEqual({ goal: { amount: 0 } });
  });

  it("asked again with its key is answered as the first time for a day, with the number it had then", async () => {
    const s = await store();
    const key = { [REQUEST_KEY]: "change-test-key-7" };
    const first = await raw(s, "goal/main", [one("goal", { amount: 0 }, { amount: 10 })], key);
    await change(s, "goal", { amount: 10 }, { amount: 0 });
    await pool.query(`UPDATE request_answers SET made_at = made_at - interval '23 hours'`);
    /* (the page sees by the number that it is an old answer: components/store/memory.ts) */
    expect(await raw(s, "goal/main", [one("goal", { amount: 0 }, { amount: 10 })], key)).toEqual(first);
    expect(first.body.rev).toBe(1);
    await pool.query(`UPDATE request_answers SET made_at = made_at - interval '2 hours'`);
    expect((await change(s, "goal", { amount: 0 }, { amount: 10 }, key)).body.rev).toBe(3);
    expect(await kept(s, "seen-goal")).toBe("10");
  });

  it("of the pause is on the store's row with it, or not kept at all", async () => {
    const s = await store();
    const { syncShopLocked } = await import("../shops");
    await syncShopLocked(s.id);
    const key = { [REQUEST_KEY]: "change-test-key-8" };
    const row = async () => (await pool.query(`SELECT paused, opened_at, updated_at FROM shops WHERE account_id = $1`, [s.id])).rows[0];
    const first = await row();
    fail = /UPDATE shops SET paused/;
    expect((await change(s, "pause", { on: false }, { on: true }, key).catch(() => ({ status: 500 }))).status).toBeGreaterThanOrEqual(500);
    expect(fail).toBeNull();
    expect([await kept(s, "seen-maintenance"), await paused(s)]).toEqual([null, false]);
    expect((await change(s, "pause", { on: false }, { on: true }, key)).status).toBe(200);
    expect(await paused(s)).toBe(true);
    /* nothing else of the row was worked out, so Diwan still sees by its date whether the rest is behind */
    expect((await row()).updated_at).toEqual(first.updated_at);
    /* a row left behind by an older save is put right by the same change asked again */
    await pool.query(`UPDATE shops SET paused = false WHERE account_id = $1`, [s.id]);
    expect((await change(s, "pause", { on: true }, { on: true })).status).toBe(200);
    expect(await paused(s)).toBe(true);
    const lines = async () => (await pool.query(`SELECT action FROM merchant_log WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => r.action);
    await vi.waitFor(async () => expect((await lines()).length).toBe(2), { timeout: 3000 });
    expect((await change(s, "pause", { on: true }, { on: false })).status).toBe(200);
    await vi.waitFor(async () => expect((await lines()).length).toBe(3), { timeout: 3000 });
    expect((await row()).opened_at).toEqual(first.opened_at);
  });

  it("closed at the setup's end and opened by him: opened for the first time then", async () => {
    const s = await store({ "seen-setup": SELLS, "seen-storefront": {}, "seen-maintenance": { on: true, ready: true } });
    await (await import("../shops")).syncShopLocked(s.id);
    const opened = async () => (await pool.query(`SELECT opened_at FROM shops WHERE account_id = $1`, [s.id])).rows[0].opened_at;
    expect(await opened()).toBeNull();
    expect((await change(s, "pause", { on: true }, { on: false })).status).toBe(200);
    expect(await opened()).not.toBeNull();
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

  it("whose answer got lost is answered when it is asked again, and is not done again", async () => {
    const s = await store();
    const key = { [REQUEST_KEY]: "change-test-key-3" };
    /* kept, but the server never heard so: the page is told it failed */
    lose = /^COMMIT/;
    expect((await change(s, "goal", { amount: 0 }, { amount: 10 }, key)).status).toBe(503);
    expect(await kinds(s, "goal")).toMatchObject({ rev: 1, values: { goal: { amount: 10 } } });
    await change(s, "goal", { amount: 10 }, { amount: 20 });
    expect(await change(s, "goal", { amount: 0 }, { amount: 10 }, key)).toEqual({ status: 200, body: { result: "ok", rev: 1, values: { goal: { amount: 10 } } } });
    expect(await kinds(s, "goal")).toMatchObject({ rev: 2, values: { goal: { amount: 20 } } });
    /* the same key with other words is another change */
    expect((await change(s, "goal", { amount: 20 }, { amount: 30 }, key)).body).toMatchObject({ rev: 3, values: { goal: { amount: 30 } } });
    /* and so is the same key and words of another store */
    const other = await store();
    expect((await change(other, "goal", { amount: 0 }, { amount: 10 }, key)).body.rev).toBe(1);
  });

  it("sent twice at once to two servers is done once", async () => {
    const s = await store();
    const key = { [REQUEST_KEY]: "change-test-key-4" };
    const body = { do: [one("goal", { amount: 0 }, { amount: 10 })] };
    const here = await route();
    vi.resetModules();
    const there = await route();
    expect(there.POST).not.toBe(here.POST);
    const [a, b] = await Promise.all([post(s, "goal", body, key, Promise.resolve(here)), post(s, "goal", body, key, Promise.resolve(there))]);
    expect(a).toEqual({ status: 200, body: { result: "ok", rev: 1, values: { goal: { amount: 10 } } } });
    expect(b).toEqual(a);
    expect(await rev(s)).toBe(1);
  });

  it("refused once may be sent again with the same key, once what stopped it is put right", async () => {
    const s = await store({ "seen-setup": { name: "Test", pays: [], pickup: true }, "seen-storefront": {}, "seen-maintenance": { on: true, ready: false } });
    const key = { [REQUEST_KEY]: "change-test-key-5" };
    expect(await change(s, "pause", { on: true }, { on: false }, key)).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["pay"] } });
    expect(await kinds(s, "pause")).toEqual({ result: "ok", rev: 0, values: { pause: { on: true, ready: false } } });
    expect((await put(s, { set: { "seen-setup": JSON.stringify({ name: "Test", pays: ["cash"], pickup: true }) } })).status).toBe(200);
    expect((await change(s, "pause", { on: true }, { on: false }, key)).status).toBe(200);
    expect(await paused(s)).toBe(false);
  });

  it("gives each change its number, one after the other, whichever way it came", async () => {
    const s = await store();
    const seen = await Promise.all([change(s, "goal", { amount: 0 }, { amount: 1 }), change(s, "qr", { logo: false }, { logo: true }), change(s, "invoice", { customTitle: "" }, { customTitle: "A" }), change(s, "invoice", { thanksText: "" }, { thanksText: "B" })]);
    expect(seen.map((r) => r.body.rev).sort()).toEqual([1, 2, 3, 4]);
    expect((await kinds(s, "invoice")).values.invoice).toMatchObject({ customTitle: "A", thanksText: "B" });
    /* several in one request are one change; the old save counts too */
    expect((await post(s, "goal", { do: [one("goal", { amount: 1 }, { amount: 2 }), one("qr", { color: "ink" }, { color: "brand" })] })).body).toEqual({ result: "ok", rev: 5, values: { goal: { amount: 2 }, qr: { logo: true, color: "brand" } } });
    expect((await put(s, { set: { "seen-freedelivery": '{"on":false}' } })).status).toBe(200);
    expect(await rev(s)).toBe(6);
    /* not done, or nothing to do: no number */
    expect((await change(s, "goal", { amount: 1 }, { amount: 3 })).status).toBe(409);
    expect((await change(s, "goal", { amount: 2 }, { amount: 2 })).body.rev).toBe(6);
    expect(await rev(s)).toBe(6);
  });

  it("of several things is done whole or not at all", async () => {
    const s = await store();
    await change(s, "qr", { color: "ink" }, { color: "brand" });
    const r = await post(s, "goal", { do: [one("goal", { amount: 0 }, { amount: 5 }), one("qr", { color: "ink" }, { color: "ink" }), one("invoice", { customTitle: "x" }, { customTitle: "y" })] });
    expect(r).toMatchObject({ status: 409, body: { result: "changed", kind: "qr", rev: 1, values: { qr: { color: "brand" } } } });
    expect(await kinds(s, "goal,invoice")).toMatchObject({ rev: 1, values: { goal: { amount: 0 }, invoice: { customTitle: "" } } });
  });

  it("is refused to a suspended store, a page of another account and another site, and nothing is kept", async () => {
    const s = await store();
    const go = (headers: Record<string, string> = {}) => change(s, "goal", { amount: 0 }, { amount: 1 }, headers);
    /* a page of today that names no account is one left from another account */
    const { POST } = await route();
    const from = (headers: Record<string, string>) => req(s, "/api/store/change/goal/main", "POST", { do: [one("goal", { amount: 0 }, { amount: 1 })] }, headers);
    const unnamed = from({ "x-dukkan-client": "1" });
    unnamed.headers.delete("X-Dukkan-Account");
    const r = await POST(unnamed);
    expect([r.status, await r.json()]).toEqual([409, { result: "other-account" }]);
    expect(await go({ "X-Dukkan-Account": "%E0%A4%A" })).toEqual({ status: 409, body: { result: "other-account" } });
    const nowhere = from({});
    nowhere.headers.delete("origin");
    expect((await POST(nowhere)).status).toBe(403);
    expect((await change({ ...s, cookie: s.cookie.replace(/.$/, "") }, "goal", { amount: 0 }, { amount: 1 })).status).toBe(401);
    /* suspended while signed in: his session counts as signed out until the store is active again */
    await (await import("../shops")).syncShopLocked(s.id);
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [s.id]);
    expect((await go()).status).toBe(401);
    expect((await kinds(s, "goal")).result).not.toBe("ok");
    expect(await kept(s, "seen-goal")).toBeNull();
    await pool.query(`UPDATE shops SET status = 'active' WHERE account_id = $1`, [s.id]);
    expect((await go()).body.rev).toBe(1);
  });

  it("is refused when it is too big, broken, or names what a page may not set", async () => {
    const s = await store();
    const bad = { status: 400, body: { result: "invalid" } };
    expect(await change(s, "invoice", { thanksText: "" }, { thanksText: "x".repeat(260_000) })).toEqual({ status: 413, body: { result: "too-big" } });
    expect(await change(s, "goal", { amount: 0 }, { amount: 1 }, { "content-length": "300000" })).toEqual({ status: 413, body: { result: "too-big" } });
    const goal = one("goal", { amount: 0 }, { amount: 1 });
    for (const body of [{}, { do: [] }, { do: goal }, { do: Array(21).fill(goal) }, [goal], { do: [goal, null] }, { do: [goal, { ...goal, op: "remove" }] }, { do: [{ ...goal, id: "other" }] }]) expect(await post(s, "goal", body), JSON.stringify(body).slice(0, 80)).toEqual(bad);
    for (const [kind, was, set] of [
      ["constructor", { amount: 0 }, { amount: 1 }],
      ["seen-goal", { amount: 0 }, { amount: 1 }],
      ["goal", { amount: 0, more: 1 }, { amount: 1, more: 2 }],
      ["goal", { other: 0 }, { amount: 1 }],
      ["qr", { colour: "ink" }, { colour: "brand" }],
      ["invoice", { toString: 1 }, { toString: 2 }],
      ["pause", { on: false, ready: false }, { on: true, ready: true }],
    ] as [string, object, object][])
      expect(await change(s, kind, was, set), kind).toEqual(bad);
    expect(await kinds(s, "goal,qr,pause")).toEqual({ result: "ok", rev: 0, values: { goal: { amount: 0 }, qr: { logo: false, color: "ink" }, pause: { on: false, ready: false } } });
  });

  it("waits its turn: four at a time of one store, and a limit of many in ten minutes", async () => {
    const s = await store();
    const other = await store();
    const held = await pool.connect();
    const all: Promise<{ status: number; body: Record<string, unknown> }>[] = [];
    const key = { [REQUEST_KEY]: "change-test-key-6" };
    try {
      await held.query("BEGIN");
      await (await import("@/server/storeOrders")).shopLock(held, s.id);
      for (const c of [["goal", { amount: 0 }, { amount: 1 }], ["qr", { logo: false }, { logo: true }], ["qr", { color: "ink" }, { color: "brand" }], ["invoice", { customTitle: "" }, { customTitle: "A" }]] as [string, object, object][]) all.push(change(s, ...c));
      await vi.waitFor(async () => expect((await pool.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND classid = 71002 AND NOT granted`)).rows[0].n).toBe(4), { timeout: 5000 });
      expect(await change(s, "invoice", { thanksText: "" }, { thanksText: "B" }, key)).toEqual({ status: 429, body: { result: "slow-down" } });
      /* no other store waits for it */
      expect((await change(other, "goal", { amount: 0 }, { amount: 1 })).status).toBe(200);
    } finally {
      await held.query("ROLLBACK");
      held.release();
    }
    expect((await Promise.all(all)).map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect((await change(s, "invoice", { thanksText: "" }, { thanksText: "B" }, key)).body.rev).toBe(5);

    const { tooManyFor } = await import("../auth");
    while (!tooManyFor(`store-change:${s.id}`, 300, 10));
    expect(await change(s, "goal", { amount: 1 }, { amount: 2 })).toEqual({ status: 429, body: { result: "slow-down" } });
    expect(await kept(s, "seen-goal")).toBe("1");
    expect((await change(other, "goal", { amount: 1 }, { amount: 2 })).status).toBe(200);
  });

  it("of the QR code is refused while Diwan has its card off, and what is saved stays", async () => {
    const s = await store();
    await change(s, "qr", { logo: false }, { logo: true });
    await diwan("store_qr", { on: false });
    expect(await change(s, "qr", { color: "ink" }, { color: "brand" })).toEqual({ status: 409, body: { result: "off" } });
    expect((await post(s, "goal", { do: [one("goal", { amount: 0 }, { amount: 5 }), one("qr", { color: "ink" }, { color: "brand" })] })).body).toEqual({ result: "off" });
    expect(await kinds(s, "qr,goal")).toEqual({ result: "ok", rev: 1, values: { qr: { logo: true, color: "ink" }, goal: { amount: 0 } } });
    await diwan("store_qr", { on: true });
    expect((await change(s, "qr", { color: "ink" }, { color: "brand" })).body.values).toEqual({ qr: { logo: true, color: "brand" } });
  });

  it("of the invoice keeps its watermark and stamp as they are while Diwan has them off, and saves the rest", async () => {
    const s = await store();
    await change(s, "invoice", { stampOn: false, stampOpacity: 30 }, { stampOn: true, stampOpacity: 50 });
    await diwan("invoice_marks", { on: false });
    const r = await change(s, "invoice", { thanksText: "", stampOn: true, watermarkOn: false }, { thanksText: "Thanks", stampOn: false, watermarkOn: true });
    const now = { thanksText: "Thanks", stampOn: true, stampOpacity: 50, watermarkOn: false };
    expect(r).toMatchObject({ status: 200, body: { rev: 2, values: { invoice: now } } });
    expect((await kinds(s, "invoice")).values.invoice).toMatchObject(now);
  });

  it("of the invoice is what its emails go by, and what the customer's invoice shows", async () => {
    const slug = `ch-${++n}`;
    const s = await store({ "seen-setup": { ...SELLS, slug }, "seen-storefront": {} });
    await (await import("../shops")).syncShopLocked(s.id);
    const { seal } = await import("../crypto");
    const { invoiceEmailSoon, invoiceForLink, invoiceToken } = await import("../invoiceEmails");
    const order = async (number: number) =>
      String(
        (
          await pool.query(
            `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, customer_email, payment_method, lang)
             VALUES ($1, $2, 'processing', '[{"id":1,"name":"Oud","qty":1,"price":5}]', 5, 5, 'pickup', $3, $4, $5, 'cash', 'en') RETURNING id`,
            [s.id, number, seal("Sara"), seal("0791234567"), seal(`i${number}-${s.id}@example.test`)],
          )
        ).rows[0].id,
      );
    const [first, second] = [await order(1), await order(2)];
    const shown = async () => ((await invoiceForLink(invoiceToken(s.id, first))) as { settings: { customTitle: string; thanksText: string } }).settings;
    const mails = async (id: string) => (await pool.query(`SELECT status FROM store_invoice_emails_sent WHERE order_id = $1`, [id])).rows.map((r) => r.status);
    mail.on = true;
    /* it starts as "delivered": confirmed sends none */
    invoiceEmailSoon(s.id, first, "processing");
    await new Promise((r) => setTimeout(r, 400));
    expect(await mails(first)).toEqual([]);
    expect((await shown()).customTitle).toBe("");
    expect((await change(s, "invoice", { sendStatuses: ["delivered"], customTitle: "", thanksText: "" }, { sendStatuses: ["processing"], customTitle: "Receipt", thanksText: "See you" })).status).toBe(200);
    expect(await shown()).toMatchObject({ customTitle: "Receipt", thanksText: "See you" });
    invoiceEmailSoon(s.id, second, "processing");
    await vi.waitFor(() => expect(mail.sent.map((m) => m.to)).toEqual([`i2-${s.id}@example.test`]), { timeout: 5000 });
    expect([await mails(first), await mails(second)]).toEqual([[], ["processing"]]);
  });

  it("of the pause is what its visitors see at once", async () => {
    const slug = `ch-${++n}`;
    const s = await store({ "seen-setup": { ...SELLS, slug }, "seen-storefront": {}, "seen-maintenance": { on: true, ready: true } });
    await (await import("../shops")).syncShopLocked(s.id);
    const { publicStore } = await import("../publicStore");
    const status = async () => (await publicStore(slug))?.status;
    expect(await status()).toBe("soon");
    await change(s, "pause", { on: true }, { on: false });
    expect(await status()).toBe("open");
    /* closed again by himself: not "coming soon" any more */
    await change(s, "pause", { on: false }, { on: true });
    expect(await status()).toBe("paused");
  });

  it("never opens a store beside a save that takes away its last way to pay", async () => {
    for (let i = 0; i < 4; i++) {
      const setup = { ...SELLS, slug: `ch-${++n}`, pays: ["cash"] };
      const s = await store({ "seen-setup": setup, "seen-storefront": {}, "seen-maintenance": { on: true, ready: false } });
      const [open, save] = await Promise.all([change(s, "pause", { on: true }, { on: false }), put(s, { set: { "seen-setup": JSON.stringify({ ...setup, pays: [] }) } })]);
      /* one of them is refused, whichever came second */
      expect([open.status, save.status].sort()).toEqual([200, 409]);
      const canPay = (JSON.parse(String(await kept(s, "seen-setup"))) as { pays: string[] }).pays.length > 0;
      expect([canPay, await paused(s)]).toEqual(open.status === 200 ? [true, false] : [false, true]);
    }
  });

  it("sent the old way with other keys is refused whole, and the others are kept when they go without it", async () => {
    const s = await store({ "seen-setup": SELLS, "seen-storefront": {}, "seen-freedelivery": { on: false } });
    await change(s, "goal", { amount: 0 }, { amount: 5 });
    const other = { "seen-freedelivery": '{"on":true,"min":20}' };
    /* a page from before: it hears 400, and sends its keys again one by one (components/serverSync.ts oneByOne) */
    for (const k of ["seen-goal", "seen-maintenance", "seen-invoice", "seen-store-qr"]) {
      expect(await put(s, { set: { ...other, [k]: "1" } })).toEqual({ status: 400, body: { result: "invalid" } });
      expect((await put(s, { set: other, remove: [k] })).status).toBe(400);
    }
    expect(await kept(s, "seen-freedelivery")).toBe('{"on":false}');
    expect((await put(s, { set: { "seen-goal": "1" } })).status).toBe(400);
    expect((await put(s, { set: other })).status).toBe(200);
    expect(JSON.parse(String(await kept(s, "seen-freedelivery")))).toMatchObject({ on: true, min: 20 });
    expect(await kinds(s, "goal")).toEqual({ result: "ok", rev: 2, values: { goal: { amount: 5 } } });
  });
});
