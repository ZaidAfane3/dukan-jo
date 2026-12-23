/* Something staff add in Diwan is added once, however many times it is sent: a double click, a try again after a lost
   answer, a payment typed again on a page opened again. On a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_twice_test npx vitest run server/diwanTwice.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const PASSWORD = "Twice-test-1!";

describe.skipIf(!ok)("an add in Diwan sent twice", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  const staff = async () => {
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`tw${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), hash, true);
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  };
  let one = "";
  let two = "";
  type Route = { POST: (r: NextRequest, c: { params: Promise<never> }) => Promise<Response> };
  /* `requestKey`: the key the page sends with it (components/sendChange.ts) */
  const post = async (route: unknown, { requestKey, ...body }: { requestKey?: string } & Record<string, unknown>, cookie = one, params: object = {}) => {
    const r = await (route as Route).POST(
      new NextRequest(`http://${HOST}/api/diwan/x`, { method: "POST", headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.4.0.${++ipN % 250}`, ...(requestKey ? { "x-request-key": requestKey } : {}) }, body: JSON.stringify(body) }),
      { params: Promise.resolve(params as never) },
    );
    return { status: r.status, body: await r.json() };
  };
  const count = async (sql: string, v: unknown[]) => Number((await pool.query(`SELECT count(*)::int AS n FROM ${sql}`, v)).rows[0].n);
  const store = async () => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`tw${k}@shop.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT (account_id) DO NOTHING`, [id]);
    return id;
  };

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    one = await staff();
    two = await staff();
  }, 60_000);

  it("a developer, an item, a theme and a staff member: made once, the same answer, one line in the log", async () => {
    const k = ++n;
    const theme = (await import("@/components/storefront/config")).defaultConfig;
    const adds = [
      { route: await import("@/app/api/diwan/marketplace/developers/route"), action: "marketplace.developer_add", body: { name: "Dev", email: `dev${k}@people.test`, company: "", status: "waiting", sharePct: 70 }, other: { name: "Dev 2" } },
      { route: await import("@/app/api/diwan/marketplace/items/route"), action: "marketplace.item_add", body: { kind: "app", key: `item-${k}`, name: "Item", description: "", price: 0, version: "1.0", developerId: null }, other: { name: "Item 2" } },
      { route: await import("@/app/api/diwan/themes/route"), action: "theme.create", body: { id: `theme-${k}`, name: { en: "Theme", ar: "ثيم" }, design: theme }, other: { name: { en: "Theme 2", ar: "ثيم" } } },
      { route: await import("@/app/api/diwan/staff/route"), action: "staff.add", body: { name: "Member", email: `member${k}@people.test`, password: "Temp-pass-99!", myPassword: PASSWORD }, other: { name: "Member 2" } },
    ];
    for (const a of adds) {
      const before = await count(`audit_log WHERE action = $1`, [a.action]);
      const sent = { ...a.body, requestKey: `key-${a.action.replace(/\W/g, "-")}-${k}` };
      const [x, y] = await Promise.all([post(a.route, sent), post(a.route, sent)]);
      expect([a.action, x.status, x.body.result]).toEqual([a.action, 200, "ok"]);
      expect(y).toEqual(x);
      expect(await post(a.route, sent)).toEqual(x);
      expect(await count(`audit_log WHERE action = $1`, [a.action])).toBe(before + 1);
      /* something else under the same name is still told it is taken, and so is another staff member with that key */
      expect(await post(a.route, { ...a.body, ...a.other, requestKey: `key-other-${a.action.length}-${k}` })).toMatchObject({ status: 409, body: { result: "taken" } });
      expect(await post(a.route, sent, two)).toMatchObject({ status: 409, body: { result: "taken" } });
    }
  }, 60_000);

  it("his own password is asked again for a staff member sent again", async () => {
    const route = await import("@/app/api/diwan/staff/route");
    const body = { name: "Member", email: `again${++n}@people.test`, password: "Temp-pass-99!", requestKey: `key-staff-again-${n}` };
    expect((await post(route, { ...body, myPassword: PASSWORD })).status).toBe(200);
    expect((await post(route, { ...body, myPassword: "wrong" })).status).toBe(403);
  });

  it("a payment: once under its key; the same money under another key is asked about first", async () => {
    const route = await import("@/app/api/diwan/shops/[id]/payments/route");
    const today = (await pool.query(`SELECT (now() AT TIME ZONE 'Asia/Amman')::date::text AS d`)).rows[0].d;
    let k = 0;
    const key = () => `twice-payment-${n}-${++k}-000000`;
    const id = await store();
    const pay = (more: object, cookie = one) => post(route, { amount: "9.99", method: "cliq", paidOn: today, reference: "R1", months: 0, myPassword: PASSWORD, key: key(), ...more }, cookie, { id });
    const paid = () => count(`payments WHERE account_id = $1`, [id]);
    const first = { key: key() };
    expect((await Promise.all([pay(first), pay(first)])).map((r) => r.body.result)).toEqual(["ok", "ok"]);
    expect(await paid()).toBe(1);
    /* the page opened again after a lost answer, another staff member, no key at all, the plan moved with it */
    const plan = { months: 1, plan: "basic", was: { plan: null, paidUntil: null } };
    for (const [more, who] of [[{}, one], [{ amount: "9.990" }, two], [{ key: undefined }, one], [plan, one]] as const) expect(await pay(more, who)).toEqual({ status: 409, body: { result: "same-payment" } });
    expect(await paid()).toBe(1);
    expect((await pool.query(`SELECT plan FROM shops WHERE account_id = $1`, [id])).rows[0].plan).toBeNull();
    expect(await count(`notifications WHERE account_id = $1 AND kind = 'paymentReceived'`, [id])).toBe(1);
    /* he says it is another one: recorded, once under its key too */
    const more = { again: true, key: key() };
    for (let i = 0; i < 2; i++) expect((await pay(more)).body).toEqual({ result: "ok" });
    expect(await paid()).toBe(2);
    /* another amount, way or reference is another payment, asked about never */
    for (const x of [{ amount: "10" }, { method: "cash" }, { reference: "R2" }, { reference: "" }]) expect((await pay(x)).body).toEqual({ result: "ok" });
    expect(await paid()).toBe(6);
  }, 60_000);

  it("two staff recording the same payment at the same moment: one is saved", async () => {
    const route = await import("@/app/api/diwan/shops/[id]/payments/route");
    const today = (await pool.query(`SELECT (now() AT TIME ZONE 'Asia/Amman')::date::text AS d`)).rows[0].d;
    const id = await store();
    const all = await Promise.all([one, two, one, two].map((who, i) => post(route, { amount: "5", method: "bank", paidOn: today, months: 0, myPassword: PASSWORD, key: `moment-payment-${n}-${i}` }, who, { id })));
    expect(all.map((r) => r.body.result).sort()).toEqual(["ok", "same-payment", "same-payment", "same-payment"]);
    expect(await count(`payments WHERE account_id = $1`, [id])).toBe(1);
  }, 60_000);

  it("a document's review sent again by who made it is \"ok\"; by another, already reviewed", async () => {
    const route = await import("@/app/api/diwan/documents/[id]/route");
    const id = await store();
    const doc = (await pool.query(`INSERT INTO documents (account_id, kind, name) VALUES ($1, 'commercial_registration', 'a.pdf') RETURNING public_id`, [id])).rows[0].public_id;
    const review = (body: object, who = one) => post(route, { status: "rejected", note: "Not clear", from: "waiting", ...body }, who, { id: doc });
    expect((await review({})).body).toEqual({ result: "ok" });
    expect((await review({})).body).toEqual({ result: "ok" });
    expect((await review({}, two)).body).toEqual({ result: "reviewed" });
    expect((await review({ status: "approved", note: "" })).body).toEqual({ result: "reviewed" });
    expect(await count(`notifications WHERE account_id = $1 AND kind = 'documentStatus'`, [id])).toBe(1);
  });
});
