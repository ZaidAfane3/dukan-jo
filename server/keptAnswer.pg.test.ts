/* A change sent again under its key after its first answer was lost (server/onceKey.ts), when what it did has been undone
   in between: it is done now, never answered with the old "ok". On a real Postgres. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_kept_test npx vitest run server/keptAnswer.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RETURNS_DEFAULT } from "@/components/returnRules";
import { REQUEST_KEY } from "@/components/sendChange";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async () => undefined,
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

const url = process.env.DATABASE_URL ?? "";
const local = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";
const PASSWORD = "Kept-test-1!";

describe.skipIf(!local)("sent again after it was undone", () => {
  let pool: import("pg").Pool;
  let hash = "";
  let n = Date.now() % 1_000_000_000;
  let me = { id: "", cookie: "" };
  let staff = { id: "", cookie: "" };
  type Route = (r: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  const req = (path: string, method: string, cookie = "", body?: unknown, key?: string) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.9.${Math.floor(++n / 250) % 250}.${n % 250}`, ...(key ? { [REQUEST_KEY]: key } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const go = async (route: unknown, r: NextRequest, params: Record<string, string> = {}) => {
    const res = await (route as Route)(r, { params: Promise.resolve(params) });
    return { ...(await res.json()), status: res.status } as { status: number; [k: string]: any };
  };
  /* one request, as often as it is asked: always the same key and words */
  const press = (route: unknown, path: string, cookie: string, body?: unknown, params?: Record<string, string>) => {
    const key = `kept-answer-${++n}`;
    return () => go(route, req(path, "POST", cookie, body, key), params);
  };
  const row = async (sql: string, ...v: unknown[]) => (await pool.query(sql, v)).rows[0];

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    hash = await (await import("./auth")).hashPassword(PASSWORD);
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('order_returns', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...RETURNS_DEFAULT, on: true })]);
  }, 60_000);
  beforeEach(async () => {
    const k = ++n;
    const id = String((await row(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, $3) RETURNING id`, `k${k}@example.test`, `+9627${k}`, hash)).id);
    const slug = `kept-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, setup_done = 9, published = true, plan = 'pro'`, [id, slug]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/", "GET"), id);
    me = { id, cookie: cookieOf(res) };
    const s = String((await row(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, `s${k}@example.test`, hash)).id);
    staff = { id: s, cookie: await staffIn(s) };
  });
  afterAll(async () => {
    await new Promise((r) => setTimeout(r, 300));
    await pool?.end();
  });
  async function staffIn(id: string) {
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/", "GET"), id, hash, true);
    return cookieOf(res);
  }

  it("2-step sign-in turned off since is turned on again, with codes that work; still on, the first codes come again", async () => {
    const on = press((await import("@/app/api/auth/totp/setup/route")).POST, "/api/auth/totp/setup", me.cookie, { password: PASSWORD, method: "email" });
    const first = await on();
    expect(first.recoveryCodes).toHaveLength(10);
    expect((await on()).recoveryCodes).toEqual(first.recoveryCodes);
    await go((await import("@/app/api/auth/totp/disable/route")).POST, req("/api/auth/totp/disable", "POST", me.cookie, { password: PASSWORD, code: first.recoveryCodes[0] }));
    expect((await row(`SELECT totp_on FROM accounts WHERE id = $1`, me.id)).totp_on).toBe(false);
    const again = await on();
    expect(again).toMatchObject({ status: 200, on: true });
    expect((await row(`SELECT totp_on FROM accounts WHERE id = $1`, me.id)).totp_on).toBe(true);
    expect(await (await import("./recovery")).useRecoveryCode(me.id, again.recoveryCodes[3])).toBe(true);
  });

  it("staff turn a merchant's 2-step off again when he turned it on since", async () => {
    const isOn = async () => (await row(`SELECT totp_on FROM accounts WHERE id = $1`, me.id)).totp_on;
    const turnOn = () => pool.query(`UPDATE accounts SET totp_on = true WHERE id = $1`, [me.id]);
    await turnOn();
    const off = press((await import("@/app/api/diwan/shops/[id]/totp/route")).POST, `/api/diwan/shops/${me.id}/totp`, staff.cookie, { reason: "lost his phone", myPassword: PASSWORD }, { id: me.id });
    expect([(await off()).status, (await off()).status, await isOn()]).toEqual([200, 200, false]);
    await turnOn();
    expect([(await off()).status, await isOn()]).toEqual([200, false]);
  });

  it("a courier proof he removed since is there again", async () => {
    const data = (await sharp(randomBytes(40 * 40 * 3), { raw: { width: 40, height: 40, channels: 3 } }).png().toBuffer()).toString("base64");
    const docs = await import("@/app/api/documents/route");
    const send = press(docs.POST, "/api/documents", me.cookie, { kind: "courier_proof", data, type: "image/png", name: "p.png", partner: "Sami", partnerKind: 1, partnerPhone: "0791234567" });
    const list = async () => (await go(docs.GET, req("/api/documents", "GET", me.cookie))).documents.map((d: { id: string }) => d.id);
    const { id } = (await send()).document;
    expect((await send()).document.id).toBe(id);
    await go((await import("@/app/api/documents/[id]/route")).DELETE, req(`/api/documents/${id}`, "DELETE", me.cookie), { id });
    expect(await list()).toEqual([]);
    const again = await send();
    expect(again.status).toBe(200);
    expect(await list()).toEqual([again.document.id]);
  });

  it("\"Sign out my other browsers\" ends the ones open now, at every press", async () => {
    const out = press((await import("@/app/api/diwan/auth/devices/route")).POST, "/api/diwan/auth/devices", staff.cookie);
    const open = async () => (await row(`SELECT count(*)::int AS n FROM staff_sessions WHERE staff_id = $1`, staff.id)).n;
    await staffIn(staff.id);
    expect([(await out()).signedOut, await open()]).toEqual([1, 1]);
    await staffIn(staff.id);
    expect(await open()).toBe(2);
    expect([(await out()).signedOut, await open()]).toEqual([1, 1]);
  });

  it("a store another member brought back is suspended again; still suspended, the repeat is ok", async () => {
    const { POST } = await import("@/app/api/diwan/shops/[id]/status/route");
    const path = `/api/diwan/shops/${me.id}/status`;
    const status = async () => (await row(`SELECT status FROM shops WHERE account_id = $1`, me.id)).status;
    const off = press(POST, path, staff.cookie, { action: "suspend", reason: "a fake store", myPassword: PASSWORD }, { id: me.id });
    expect([(await off()).status, (await off()).status, await status()]).toEqual([200, 200, "suspended"]);
    await press(POST, path, staff.cookie, { action: "reactivate", myPassword: PASSWORD }, { id: me.id })();
    expect(await status()).toBe("active");
    expect([(await off()).status, await status()]).toEqual([200, "suspended"]);
  });

  it("a plan somebody else changed since is said, never the old ok", async () => {
    const { POST } = await import("@/app/api/diwan/shops/[id]/plan/route");
    const set = press(POST, `/api/diwan/shops/${me.id}/plan`, staff.cookie, { plan: "basic", paidUntil: null, was: { plan: "pro", paidUntil: null }, myPassword: PASSWORD }, { id: me.id });
    expect([(await set()).status, (await set()).status]).toEqual([200, 200]);
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [me.id]);
    expect(await set()).toMatchObject({ status: 409, result: "changed", plan: "growth" });
  });

  it("a password reset since is not said to be the new one", async () => {
    const change = press((await import("@/app/api/account/password/route")).POST, "/api/account/password", me.cookie, { current: PASSWORD, next: "Another-pass-2!" });
    expect([(await change()).status, (await change()).status]).toEqual([200, 200]);
    await pool.query(`UPDATE accounts SET password_hash = $2 WHERE id = $1`, [me.id, hash]);
    expect((await change()).status).toBe(200);
    const { checkPassword } = await import("./auth");
    expect(await checkPassword("Another-pass-2!", (await row(`SELECT password_hash FROM accounts WHERE id = $1`, me.id)).password_hash)).toBe(true);
  });

  it("a return he refused since is opened anew", async () => {
    const products = [{ id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard", cost: 4 }];
    const { slug } = await row(`SELECT slug FROM shops WHERE account_id = $1`, me.id);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [me.id, key, JSON.stringify(value)]);
    const { placeStoreOrder, setStoreOrderStatus } = await import("./storeOrders");
    const placed = await placeStoreOrder(slug, { lines: [{ id: 1, qty: 3 }], customer: { name: "Sara Test", phone: "0791112223", fulfil: "pickup", pay: "cash" }, lang: "en" });
    expect(placed.status).toBe(200);
    const o = await row(`SELECT id, number FROM store_orders WHERE account_id = $1`, me.id);
    for (const st of ["processing", "delivered"]) expect(await setStoreOrderStatus(me.id, String(o.id), st)).toMatchObject({ result: "ok" });
    const open = press((await import("@/app/api/returns/route")).POST, "/api/returns", me.cookie, { source: "store", number: Number(o.number), lines: [{ i: 0, q: 1 }], reason: "other", note: "" });
    const { id } = await open();
    expect((await open()).id).toBe(id);
    expect((await go((await import("@/app/api/returns/[id]/route")).POST, req(`/api/returns/${id}`, "POST", me.cookie, { step: "refuse", reason: "not ours" }), { id })).status).toBe(200);
    const again = await open();
    expect(again.status).toBe(200);
    expect((await row(`SELECT status FROM order_returns WHERE id = $1`, again.id)).status).toBe("accepted");
  });

  it("a draft or a page deleted since is made again; still there, the first one is named", async () => {
    const draft = press((await import("@/app/api/campaigns/route")).POST, "/api/campaigns", me.cookie, { channel: "email", subject: "Hello", heading: "", body: "News", buttonLabel: "", buttonUrl: "", audience: { all: true } });
    const page = press((await import("@/app/api/diwan/pages/route")).POST, "/api/diwan/pages", staff.cookie, { slug: `kept-${++n}`, titleEn: "Kept", titleAr: "صفحة" });
    for (const [make, table, idOf] of [[draft, "store_campaigns", (r: any) => r.campaign.id], [page, "dukkan_pages", (r: any) => r.id]] as const) {
      const first = idOf(await make());
      expect(idOf(await make())).toBe(first);
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [first]);
      const second = idOf(await make());
      expect(second).not.toBe(first);
      expect((await pool.query(`SELECT 1 FROM ${table} WHERE id = $1`, [second])).rowCount).toBe(1);
    }
  });

  it("\"Tell them it's back\" tells the ones who asked since", async () => {
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-products', $2)`, [me.id, JSON.stringify([{ id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard" }])]);
    const { seal } = await import("./crypto");
    const wait = () => pool.query(`INSERT INTO store_signups (account_id, kind, source, email, email_hash, lang, product_id, size) VALUES ($1, 'back_in_stock', 'product', $2, $3, 'en', 1, '')`, [me.id, seal(`w${++n}@example.test`), `h${n}`]);
    const left = async () => (await row(`SELECT count(*)::int AS n FROM store_signups WHERE account_id = $1 AND notified_at IS NULL`, me.id)).n;
    const tell = press((await import("@/app/api/store-signups/back-in-stock/route")).POST, "/api/store-signups/back-in-stock", me.cookie, { product: 1, size: "" });
    await wait();
    expect(await tell()).toMatchObject({ result: "ok", sent: 1 });
    expect(await tell()).toMatchObject({ result: "ok", sent: 1 });
    await wait();
    expect([(await tell()).status, await left()]).toEqual([200, 0]);
  });
});
