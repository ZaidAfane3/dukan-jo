/* The discounts, one change at a time, beside the orders that use them, on a real Postgres. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_discounts_test npx vitest run server/store/discounts.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Coupon } from "@/components/records";
import { REQUEST_KEY } from "@/components/sendChange";
import { LIST, rowsToSend } from "@/components/store/categories";
import type { Row } from "@/components/store/kinds";

vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the next query whose words match is done, but its answer is lost on the way back. A COMMIT: only of a change that kept
   its answer, never of a sweep that runs beside it. */
let lose: RegExp | null = null;
const answered = new WeakSet<pg.Client>();
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  if (/^BEGIN/.test(text)) answered.delete(this);
  if (/INSERT INTO request_answers/.test(text)) answered.add(this);
  if (!lose?.test(text) || (/^COMMIT/.test(text) && !answered.has(this))) return send.apply(this, a);
  lose = null;
  return (send.apply(this, a) as Promise<unknown>).then(() => Promise.reject(new Error("lost")));
};

describe.skipIf(!ok)("the discounts of a store on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; slug: string; cookie: string };
  const id = () => `n${(++n).toString(36).padStart(10, "0")}`;
  const row = (rid: string, code: string, more: object = {}): Coupon & Row => ({ id: rid, type: 0, dtype: "order", name: "", code, kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, description: "", ...more }) as Coupon & Row;

  async function store(coupons: unknown[] = [], plan = "pro"): Promise<Store> {
    const k = ++n;
    const email = `d${k}@example.test`;
    const slug = `disc-${k}`;
    const sid = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3)`, [sid, slug, plan]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash"] };
    for (const [key, value] of Object.entries({ "seen-setup": setup, "seen-storefront": {}, "seen-products": [{ id: 1, name: "Oud", price: 10, quantity: 500, kind: "standard" }], "seen-coupons": coupons })) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [sid, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), sid);
    return { id: sid, email, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const req = (s: Store, path: string, method: string, body?: string, headers: Record<string, string> = {}) =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.9.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), ...headers }, ...(body === undefined ? {} : { body }) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;
  type Asked = { op: string; id: string } & Record<string, unknown>;
  const op = (o: string, rid: string, more: object = {}): Asked => ({ op: o, kind: "discounts", id: rid, ...more });
  const add = (rid: string, code: string, more: object = {}) => op("add", rid, { value: { type: 0, dtype: "order", code, kind: "percent", value: 10, ...more } });
  const off = (rid: string, was: number, to: number) => op("set", rid, { was: { type: 0, dtype: "order", kind: "percent", value: was, validDays: 0 }, set: { type: 0, dtype: "order", kind: "percent", value: to, validDays: 0 } });
  const active = (rid: string, to: boolean) => op("set", rid, { was: { active: !to }, set: { active: to } });
  const recode = (rid: string, was: string, to: string) => op("set", rid, { was: { method: null, code: was, name: "" }, set: { method: null, code: to, name: "" } });
  const route = () => import("@/app/api/store/change/[kind]/[id]/route");
  async function ask(s: Store, ops: Asked[], key?: string, via = route()): Promise<{ status: number; body: Body }> {
    const r = await (await via).POST(req(s, `/api/store/change/${String(ops[0].kind)}/${ops[0].id}`, "POST", JSON.stringify({ do: ops }), key ? { [REQUEST_KEY]: key } : {}));
    return { status: r.status, body: await r.json() };
  }
  /* two categories of his change names, in the window of them: his discounts follow */
  const CATS = [{ id: "w", ar: "", en: "Women" }, { id: "k", ar: "", en: "Kids" }];
  const swap = { op: "list", kind: "categories", id: LIST, rows: rowsToSend(CATS, [{ ...CATS[0], en: "Kids" }, { ...CATS[1], en: "Women" }]) };
  const withCats = async (s: Store) => {
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-categories', $2)`, [s.id, JSON.stringify(CATS)]);
    return s;
  };
  const saved = async (s: Store): Promise<Row[]> => JSON.parse((await (await import("./values")).savedValue(pool, s.id, "seen-coupons")) ?? "[]");
  const list = async (s: Store): Promise<Body[]> => (await (await (await import("@/app/api/store/kinds/route")).GET(req(s, "/api/store/kinds?of=discounts", "GET"))).json()).values.discounts;
  const one = async (s: Store, rid: string) => (await list(s)).find((c) => c.id === rid);
  const rev = async (s: Store) => (await import("./values")).revNow(pool, s.id);
  const put = async (s: Store, body: object) => {
    const r = await (await import("@/app/api/store/route")).PUT(req(s, "/api/store", "PUT", JSON.stringify(body), { "x-dukkan-client": "1" }));
    return { status: r.status, body: (await r.json()) as Body };
  };
  const place = async (s: Store, coupon = "", phone = `079${1_000_000 + ((++n * 7919) % 8_999_999)}`) => (await import("../storeOrders")).placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], coupon, customer: { name: "Sara Test", phone, fulfil: "pickup", pay: "cash" }, lang: "en" });
  const orderIds = async (s: Store) => (await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => String(r.id));
  const move = async (s: Store, oid: string, to: string) => (await import("../storeOrders")).setStoreOrderStatus(s.id, oid, to);
  const plan = (s: Store, to: string) => pool.query(`UPDATE shops SET plan = $2 WHERE account_id = $1`, [s.id, to]);

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(() => void (lose = null));
  afterAll(() => pool?.end());

  it("each change sent twice, one after the other or both at once, is done once and answered the same", async () => {
    const [a, b] = [id(), id()];
    const s = await withCats(await store([row(a, "AAA", { applies: "cats", cats: ["Women", "Kids"] })]));
    const steps: Asked[] = [add(b, "BBB"), off(a, 10, 20), op("remove", a), op("restore", a), swap];
    for (const [i, x] of steps.entries()) {
      const key = `twice-key-${n}-${i}`;
      const first = await Promise.all([ask(s, [x], key), ask(s, [x], key)]);
      expect(first[0], JSON.stringify(first)).toEqual(first[1]);
      expect(first[0].status).toBe(200);
      expect(await ask(s, [x], key)).toEqual(first[0]);
      expect(await rev(s), x.op).toBe(i + 1);
    }
    expect(await list(s)).toMatchObject([{ id: b, code: "BBB", used: 0, active: true, created: expect.any(Number) }, { id: a, value: 20, cats: ["Kids", "Women"] }]);
  });

  it("an answer that got lost: the same request again is answered, also by a server just started; a new one finds it done", async () => {
    const a = id();
    const s = await store();
    const make = add(a, "AAA");
    lose = /^COMMIT/;
    expect((await ask(s, [make], "lost-key-0001")).status).toBe(503);
    vi.resetModules();
    const r = await ask(s, [make], "lost-key-0001");
    expect(r).toMatchObject({ status: 200, body: { rev: 1, items: { discounts: [{ id: a, at: 0, value: { code: "AAA" } }] } } });
    /* the kept answer gone: still one */
    await pool.query(`DELETE FROM request_answers`);
    expect(await ask(s, [make], "lost-key-0001")).toMatchObject({ status: 200, body: { rev: 1 } });
    expect(await saved(s)).toHaveLength(1);
  });

  it("names swapped, the answer lost, sent again hours later and after a restart: swapped once", async () => {
    const a = id();
    const s = await withCats(await store([row(a, "AAA", { applies: "cats", cats: ["Women"] }), { ...row(id(), "BBB", { applies: "cats", cats: ["Kids"] }), removed: Date.now() }]));
    lose = /^COMMIT/;
    expect((await ask(s, [swap], "swap-key-0001")).status).toBe(503);
    await pool.query(`UPDATE request_answers SET made_at = made_at - interval '20 hours'`);
    vi.resetModules();
    expect((await ask(s, [swap], "swap-key-0001")).status).toBe(200);
    expect((await saved(s)).map((c) => c.cats)).toEqual([["Kids"], ["Women"]]);
  });

  it("two new ones with one code at the same time: one is kept", async () => {
    const s = await store();
    const [a, b] = [id(), id()];
    const two = await Promise.all([ask(s, [add(a, "SAME")]), ask(s, [add(b, "SAME")])]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(two.find((r) => r.status === 409)?.body).toMatchObject({ result: "code-taken" });
    expect(await saved(s)).toHaveLength(1);
  });

  it("a code is one discount's: new, changed or brought back, never an automatic one's or a deleted one's", async () => {
    const [a, b, c] = [id(), id(), id()];
    const s = await store([row(a, "AAA"), row(b, "BBB"), row(c, "", { method: "auto", name: "Sale" })]);
    expect((await ask(s, [recode(b, "BBB", "AAA")])).body).toMatchObject({ result: "code-taken", id: b });
    expect((await ask(s, [op("remove", a)])).status).toBe(200);
    expect((await ask(s, [recode(b, "BBB", "AAA")])).status).toBe(200);
    expect((await ask(s, [op("restore", a)])).body).toEqual({ result: "code-taken", id: a });
    expect((await list(s)).map((x) => x.id)).toEqual([b, c]);
    /* back with another code in the same request: only the outcome counts */
    expect((await ask(s, [op("restore", a), recode(a, "AAA", "CCC")])).status).toBe(200);
    expect((await list(s)).map((x) => x.code)).toEqual(["CCC", "AAA", ""]);
    /* two that had one code before: each can still be edited */
    const old = await store([row(a, "AAA"), row(b, "AAA")]);
    expect((await ask(old, [off(a, 10, 15)])).status).toBe(200);
    expect((await ask(old, [op("remove", b)])).status).toBe(200);
    expect((await ask(old, [op("restore", b), recode(b, "AAA", "AAA")])).body).toMatchObject({ result: "code-taken" });
  });

  it("an edit beside a switch: both. Two edits of the amount: one. A delete beside an edit: never half", async () => {
    for (let k = 0; k < 4; k++) {
      const a = id();
      const s = await store([row(a, "AAA")]);
      expect((await Promise.all([ask(s, [off(a, 10, 20)]), ask(s, [active(a, false)])])).map((r) => r.status)).toEqual([200, 200]);
      expect(await one(s, a)).toMatchObject({ value: 20, active: false });
      const two = await Promise.all([ask(s, [off(a, 20, 30)]), ask(s, [off(a, 20, 40)])]);
      expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
      const now = (await one(s, a))?.value;
      expect(two.find((r) => r.status === 409)?.body).toMatchObject({ result: "changed", items: { discounts: [{ id: a, value: { value: now } }] } });
      const [del, edit] = await Promise.all([ask(s, [op("remove", a)]), ask(s, [off(a, now, 50)])]);
      expect(del.status).toBe(200);
      expect([200, 409]).toContain(edit.status);
      expect(await list(s)).toEqual([]);
      expect((await saved(s))[0]).toMatchObject({ value: edit.status === 200 ? 50 : now, removed: expect.any(Number) });
    }
  });

  it("20 orders beside 20 edits: every use is counted and the last edit stands", async () => {
    const a = id();
    const s = await store([row(a, "AAA")]);
    const edits = (async () => {
      for (let v = 0; v < 20; v++) expect((await ask(s, [off(a, 10 + v, 11 + v)])).status).toBe(200);
    })();
    const orders = await Promise.all(Array.from({ length: 20 }, () => place(s, "AAA")));
    await edits;
    expect(orders.map((r) => r.status)).toEqual(Array(20).fill(200));
    expect(await one(s, a)).toMatchObject({ used: 20, value: 30 });
    expect(await rev(s)).toBe(40);
  }, 60_000);

  it("the last use of a code, two orders at once: one passes; cancelled, back and refunded it follows", async () => {
    const a = id();
    const s = await store([row(a, "AAA", { limit: 1 })]);
    const two = await Promise.all([place(s, "AAA"), place(s, "AAA")]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    const [oid] = await orderIds(s);
    const used = async () => (await one(s, a))?.used;
    expect([await used(), await rev(s)]).toEqual([1, 1]);
    await move(s, oid, "cancelled");
    expect([await used(), await rev(s)]).toEqual([0, 2]);
    await move(s, oid, "pending");
    expect([await used(), await rev(s)]).toEqual([1, 3]);
    /* confirmed, it takes its pieces: his products changed */
    await move(s, oid, "processing");
    expect([await used(), await rev(s)]).toEqual([1, 4]);
    /* an edit from a page that saw it unused lowers nothing */
    expect((await ask(s, [off(a, 10, 20)])).status).toBe(200);
    expect(await used()).toBe(1);
  });

  it("deleted: its code is refused in the cart and its customers' next-order codes end; back, both work", async () => {
    const [a, b] = [id(), id()];
    const s = await store([row(a, "AAA"), row(b, "NEXT", { type: 3, validDays: 30, from: "2026-12-01" })]);
    const { checkStoreCoupon } = await import("../storeOrders");
    const phone = "0791234599";
    expect((await place(s, "", phone)).status).toBe(200);
    await move(s, (await orderIds(s))[0], "delivered");
    const code = String((await pool.query(`SELECT code FROM store_next_codes WHERE account_id = $1`, [s.id])).rows[0].code);
    const say = async (c: string) => (await checkStoreCoupon(s.slug, c)).body;
    expect([await say("AAA"), await say(code)]).toMatchObject([{ result: "ok" }, { result: "ok" }]);
    await ask(s, [op("remove", a)]);
    await ask(s, [op("remove", b)]);
    expect([await say("AAA"), await say(code)]).toEqual([{ result: "refused", why: "unknown" }, { result: "refused", why: "offerEnded" }]);
    expect((await place(s, "AAA")).status).toBe(409);
    await ask(s, [op("restore", a)]);
    await ask(s, [op("restore", b)]);
    expect([await say("AAA"), await say(code)]).toMatchObject([{ result: "ok" }, { result: "ok" }]);
    expect((await place(s, code, phone)).status).toBe(200);
    expect(await one(s, b)).toMatchObject({ from: "2026-12-01", used: 1 });
  });

  it("the Undo of a new one that an order used since is refused", async () => {
    const a = id();
    const s = await store();
    const made = (await ask(s, [add(a, "AAA")])).body.items.discounts[0].value;
    await place(s, "AAA");
    expect((await ask(s, [op("remove", a, { was: made })])).body).toMatchObject({ result: "changed", items: { discounts: [{ id: a, value: { used: 1 } }] } });
    expect((await ask(s, [op("remove", a, { was: { ...made, used: 1 } })])).status).toBe(200);
  });

  it("orders of his store preview, kept with his own orders: each counts once, sent twice too, and gives it back", async () => {
    const [a, b] = [id(), id()];
    const s = await store([row(a, "AAA"), row(b, "BBB")]);
    const mine = (number: number, more: object = {}) => ({ id: number, customer: "Sara", phone: "0791234567", total: 9, items: [{ id: 1, name: "Oud", qty: 1, price: 10 }], status: "pending", channel: 1, held: false, created: 1_798_000_000_000 + number, discounts: [{ id: a, code: "AAA" }], ...more });
    const keep = (orders: object[], base?: string) => put(s, { set: { "seen-orders": JSON.stringify(orders) }, ...(base === undefined ? {} : { base: { "seen-orders": base } }) });
    const uses = async () => (await list(s)).map((c) => c.used);
    const first = await keep([mine(1001)], "");
    expect([first.status, await uses()]).toEqual([200, [1, 0]]);
    /* the same again, its answer lost */
    await keep([mine(1001)], "");
    expect(await uses()).toEqual([1, 0]);
    /* a second tab, from the same start: both orders are kept, each counted */
    const now = first.body.versions?.["seen-orders"] as string;
    expect((await keep([mine(1002, { discounts: [b] }), mine(1001)], now)).status).toBe(200);
    expect(await uses()).toEqual([1, 1]);
    const { valueVersion } = await import("../storeVersion");
    const { savedValue } = await import("./values");
    const step = async (orders: object[]) => {
      expect((await keep(orders, valueVersion((await savedValue(pool, s.id, "seen-orders")) ?? ""))).status).toBe(200);
      return uses();
    };
    expect(await step([mine(1002, { discounts: [b] }), mine(1001, { status: "cancelled" })])).toEqual([0, 1]);
    expect(await step([mine(1002, { discounts: [b] }), mine(1001)])).toEqual([1, 1]);
    expect(await step([mine(1002, { discounts: [b], status: "refunded" }), mine(1001, { status: "delivered" })])).toEqual([1, 0]);
    /* one kept as stale is not written, so it counts nothing */
    const stale = await keep([mine(1003)], "another");
    expect(stale.body.stale ?? stale.body.result).toBeTruthy();
    expect(await uses()).toEqual([1, 0]);
  });

  it("the old way in is shut: a save naming the discounts is refused whole, one without them goes through", async () => {
    const s = await store([row(id(), "AAA")]);
    const before = await saved(s);
    for (const body of [{ set: { "seen-coupons": "[]", "seen-reports": "[]" } }, { remove: ["seen-coupons"] }]) expect(await put(s, body)).toEqual({ status: 400, body: { result: "invalid" } });
    expect(await saved(s)).toEqual(before);
    expect((await put(s, { set: { "seen-reports": "[]" }, base: { "seen-reports": "" } })).status).toBe(200);
  });

  it("a long Save whose answer was lost, then only its code changed: the new code is kept", async () => {
    const a = id();
    const s = await store();
    const picks = Array.from({ length: 20_000 }, (_, i) => 1_000_000_000 + i);
    const make = add(a, "AAA", { dtype: "prod", picks });
    expect(JSON.stringify(make).length).toBeGreaterThan(200_000);
    lose = /^COMMIT/;
    expect((await ask(s, [make], "long-key-0002")).status).toBe(503);
    /* the page sends the first one again, then what he changed on it (memory.ts addItem) */
    expect((await ask(s, [make], "long-key-0002")).status).toBe(200);
    expect((await ask(s, [recode(a, "AAA", "BBB")], "long-key-0003")).status).toBe(200);
    expect(await one(s, a)).toMatchObject({ code: "BBB" });
    expect(await saved(s)).toHaveLength(1);
  });

  it("a page's own number of uses, day, mark or half a group is no change", async () => {
    const a = id();
    const s = await store([row(a, "AAA")]);
    const before = await saved(s);
    const bad = [add(id(), "BBB", { used: 5 }), add(id(), "BBB", { created: 5 }), add(id(), "BBB", { from: "2026-01-01" }), add(id(), "BBB", { removed: 5 }), op("set", a, { was: { used: 0 }, set: { used: 9 } }), op("set", a, { was: { value: 10 }, set: { value: 20 } }), off(a, 10, 150), add("categories", "BBB"), add(id(), "NEXTORDERPREFIX", { type: 3, validDays: 30 })];
    for (const x of bad) expect(await ask(s, [x]), JSON.stringify(x)).toEqual({ status: 400, body: { result: "invalid" } });
    expect(await saved(s)).toEqual(before);
    expect(await rev(s)).toBe(0);
  });

  it("a next-order prefix leaves room for each customer's letters, also when another kind of discount becomes one", async () => {
    const [a, b] = [id(), id()];
    const s = await store([row(a, "ABCDEFGHIJKLMNOPQR"), row(b, "NEXTORDERPREFIX", { type: 3, validDays: 30 })]);
    const kind = (type: number, validDays: number) => ({ type, dtype: "order", kind: "percent", value: 10, validDays });
    const next = op("set", a, { was: kind(0, 0), set: kind(3, 30) });
    expect(await ask(s, [next])).toEqual({ status: 400, body: { result: "invalid" } });
    expect(await one(s, a)).toMatchObject({ type: 0 });
    expect((await ask(s, [next, recode(a, "ABCDEFGHIJKLMNOPQR", "NEXT")])).status).toBe(200);
    /* one that is long already: its other fields can still be changed */
    expect((await ask(s, [op("set", b, { was: kind(3, 30), set: kind(3, 60) })])).status).toBe(200);
  });

  it("20,000 chosen products are kept with a short answer; past the most a value holds it is refused, and a deleted one makes room", async () => {
    const [a, b, c] = [id(), id(), id()];
    const s = await store();
    const picks = Array.from({ length: 20_000 }, (_, i) => 100_000 + i);
    const long = add(a, "AAA", { dtype: "prod", picks });
    const r = await ask(s, [long], "long-key-0001");
    expect(r.body).toMatchObject({ result: "ok", rev: 1 });
    expect(r.body.items).toBeUndefined();
    expect(await ask(s, [long], "long-key-0001")).toEqual(r);
    expect((await one(s, a))?.picks).toHaveLength(20_000);
    const fill = (len: number) => ({ ...row(b, "BBB"), padding: "x".repeat(len) });
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-coupons'`, [s.id, JSON.stringify([fill(2_990_000)])]);
    const more = add(c, "CCC", { dtype: "prod", picks });
    expect(await ask(s, [more])).toMatchObject({ status: 413, body: { result: "too-big" } });
    expect((await ask(s, [op("remove", b)])).status).toBe(200);
    expect((await ask(s, [more])).status).toBe(200);
    expect((await saved(s)).map((x) => x.id)).toEqual([c]);
  });

  it("a next-order code without the plan is kept off, one that is on stays on", async () => {
    const [a, b, c] = [id(), id(), id()];
    const next = (rid: string, code: string) => add(rid, code, { type: 3, validDays: 30 });
    const s = await store([], "basic");
    const r = await ask(s, [next(a, "NEXT")], "plan-key-0001");
    expect(r.body).toMatchObject({ result: "ok", data: { planHeld: "nextOrder" }, items: { discounts: [{ value: { active: false } }] } });
    /* sent again it is the same one, and says the same */
    expect(await ask(s, [next(a, "NEXT")], "plan-key-0001")).toEqual(r);
    expect((await ask(s, [next(a, "NEXT")])).body).toMatchObject({ result: "ok", rev: 1 });
    expect((await ask(s, [active(a, true)])).body.data).toEqual({ planHeld: "nextOrder" });
    expect((await one(s, a))?.active).toBe(false);
    await plan(s, "growth");
    expect((await ask(s, [active(a, true)])).body.data).toBeUndefined();
    expect((await ask(s, [next(b, "MORE")])).body.items.discounts[0].value.active).toBe(true);
    await plan(s, "basic");
    const edit = op("set", a, { was: { limit: 0 }, set: { limit: 5 } });
    expect((await ask(s, [edit])).body.data).toBeUndefined();
    /* deleted and taken back: as it was */
    await ask(s, [op("remove", a)]);
    expect((await ask(s, [op("restore", a)])).body.data).toBeUndefined();
    await ask(s, [active(b, false)]);
    await ask(s, [op("remove", b)]);
    expect((await ask(s, [op("restore", b), active(b, true)])).body.data).toEqual({ planHeld: "nextOrder" });
    expect((await list(s)).map((x) => [x.id, x.active])).toEqual([[b, false], [a, true]]);
    /* another kind of discount is not asked about */
    expect((await ask(s, [add(c, "CCC")])).body.data).toBeUndefined();
  });
});
