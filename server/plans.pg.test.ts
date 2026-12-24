/* The plans at every place the server enforces them, and the free start, on a real Postgres. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_plans_test npx vitest run server/plans.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanProduct, type Product } from "@/components/records";
import { addOf, productDiff } from "@/components/store/products";
import { PLANS_DEFAULT, type PlanId, type PlansSetting } from "@/components/plans";

const mails = vi.hoisted(() => [] as { subject: string; to: string }[]);
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: { subject: string; to: string }) => void mails.push(e),
  sendEmailSoon: (e: { subject: string; to: string }) => void mails.push(e),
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
const PASSWORD = "Plans-test-1!";
const products = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ id: from + i, name: `P${from + i}`, price: 5, unlimited: true, quantity: 500, kind: "physical" }));

describe.skipIf(!ok)("plans on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let staffCookie = "";
  let ipN = 0;

  const setPlans = async (s: Partial<PlansSetting> = {}) =>
    void (await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PLANS_DEFAULT, ...s })]));

  const req = (path: string, method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.1.${Math.floor(++ipN / 250)}.${ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");

  /* an open store with pickup and cash, and `list` for its products */
  async function store(plan: PlanId | null = null, list: unknown[] = products(1)) {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const email = `t${k}@example.test`;
    const slug = `shop-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $3, 9, true, $4)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, published = true, plan = $4`,
      [id, slug, slug, plan],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", list], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug, email };
  }
  const signIn = async (id: string) => {
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, req("/"), id);
    return cookieOf(res);
  };
  let who = 0;
  const order = async (slug: string) => {
    const { placeStoreOrder } = await import("./storeOrders");
    const p = String(1_000_000 + (++who % 8_999_999));
    return placeStoreOrder(slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Test Person", phone: `079${p}`, fulfil: "pickup", pay: "cash" }, lang: "en" });
  };
  const free = async (id: string) => (await pool.query(`SELECT free_used_at, free_used_of, free_paused_told FROM shops WHERE account_id = $1`, [id])).rows[0];
  const bell = async (id: string) => (await pool.query(`SELECT kind FROM notifications WHERE account_id = $1 AND kind LIKE 'free%' ORDER BY id`, [id])).rows.map((r) => r.kind);
  const daysAgo = (id: string, d: number) => pool.query(`UPDATE shops SET free_used_at = free_used_at - make_interval(days => $2) WHERE account_id = $1`, [id, d]);
  const save = async (cookie: string, set: Record<string, unknown>) => {
    const { PUT } = await import("@/app/api/store/route");
    const res = await PUT(req("/api/store", "PUT", { set: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, JSON.stringify(v)])) }, cookie));
    return { status: res.status, body: await res.json() };
  };
  const stored = async (id: string, key: string) => JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [id, key])).rows[0].value);
  const live = (list: { deletedAt?: number }[]) => list.filter((p) => !p.deletedAt).length;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { hashPassword } = await import("./auth");
    const hash = await hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`s${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    const { startStaffSession } = await import("./staff");
    expect(await startStaffSession(res, req("/"), String(s.rows[0].id), hash, true)).toBe(true);
    staffCookie = cookieOf(res);
  }, 60_000);
  beforeEach(() => setPlans());
  afterAll(() => setPlans());

  /* ---------- the free start ---------- */

  it("orders 1 to 5 are free; the 5th saves the day and tells him once; more orders come in during the days", async () => {
    const s = await store();
    for (let i = 0; i < 4; i++) expect(await order(s.slug)).toMatchObject({ status: 200 });
    expect((await free(s.id)).free_used_at).toBe(null);
    expect((await order(s.slug)).status).toBe(200);
    const at = (await free(s.id)).free_used_at;
    expect(at).not.toBe(null);
    expect(await bell(s.id)).toEqual(["freeUsed"]);
    expect((await order(s.slug)).status).toBe(200);
    await daysAgo(s.id, 2);
    expect((await order(s.slug)).status).toBe(200);
    expect(await bell(s.id)).toEqual(["freeUsed"]);
    /* a cancelled order moves nothing */
    await pool.query(`DELETE FROM store_orders WHERE account_id = $1`, [s.id]);
    await (await import("./freeStart")).noteFreeUsed(s.id);
    expect((await free(s.id)).free_used_at.getTime()).toBe(at.getTime() - 2 * 86_400_000);
  });

  it("after the days: the order is refused and nothing is written, the store page still opens and says so; a plan starts it at once", async () => {
    const s = await store();
    for (let i = 0; i < 5; i++) await order(s.slug);
    await daysAgo(s.id, 3);
    const count = async () => (await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].n;
    expect(await order(s.slug)).toEqual({ status: 409, body: { result: "orders-paused" } });
    expect(await count()).toBe(5);
    const { publicStore } = await import("./publicStore");
    const page = (await publicStore(s.slug)) as { state?: string; ordersPaused?: boolean };
    expect(page.ordersPaused).toBe(true);
    /* he is told once that orders paused */
    const { sweepFreeStarts } = await import("./freeStart");
    await sweepFreeStarts();
    await sweepFreeStarts();
    expect(await bell(s.id)).toEqual(["freeUsed", "freePaused"]);
    /* and by email, once, on the sweep's queue */
    const { sendQueuedNotices } = await import("./notify");
    const { freePausedEmail } = await import("./emailWords");
    const paused = () => mails.filter((m) => m.to === s.email && m.subject.includes(freePausedEmail("ar").subject)).length;
    mails.length = 0;
    await sendQueuedNotices();
    await sendQueuedNotices();
    expect(paused()).toBe(1);
    /* staff give him a plan */
    const { POST } = await import("@/app/api/diwan/shops/[id]/plan/route");
    const res = await POST(req(`/api/diwan/shops/${s.id}/plan`, "POST", { plan: "basic", paidUntil: null, was: { plan: null, paidUntil: null }, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id: s.id }) });
    expect(res.status).toBe(200);
    expect((await order(s.slug)).status).toBe(200);
    expect(((await publicStore(s.slug)) as { ordersPaused?: boolean }).ordersPaused).toBeUndefined();
  });

  it("a suspended store is told nothing about its free start; opened again it is told what is true then, once", async () => {
    const { sweepFreeStarts } = await import("./freeStart");
    const { sendQueuedNotices } = await import("./notify");
    const { freePausedEmail, freeUsedEmail } = await import("./emailWords");
    const sweep = async () => (await sweepFreeStarts(), await sendQueuedNotices());
    const sent = (to: { email: string }, subject: string) => mails.filter((m) => m.to === to.email && m.subject.includes(subject)).length;
    const status = (id: string, v: string) => pool.query(`UPDATE shops SET status = $2 WHERE account_id = $1`, [id, v]);
    const pausedSubject = freePausedEmail("ar").subject;
    /* its days end while it is suspended */
    const s = await store();
    for (let i = 0; i < 5; i++) await order(s.slug);
    await sweep();
    await status(s.id, "suspended");
    await daysAgo(s.id, 3);
    mails.length = 0;
    await sweep();
    await sweep();
    expect([await bell(s.id), sent(s, pausedSubject)]).toEqual([["freeUsed"], 0]);
    await status(s.id, "active");
    await sweep();
    await sweep();
    expect([await bell(s.id), sent(s, pausedSubject)]).toEqual([["freeUsed", "freePaused"], 1]);
    /* told before it was suspended: not told again */
    await status(s.id, "suspended");
    await sweep();
    await status(s.id, "active");
    await sweep();
    expect(await bell(s.id)).toEqual(["freeUsed", "freePaused"]);
    /* suspended between the notice and its email: the email does not go */
    const mid = await store();
    for (let i = 0; i < 5; i++) await order(mid.slug);
    await sweep();
    await daysAgo(mid.id, 3);
    mails.length = 0;
    await sweepFreeStarts();
    await status(mid.id, "suspended");
    await sendQueuedNotices();
    expect(sent(mid, pausedSubject)).toBe(0);
    /* an old store over the number, suspended: its days start when it opens again */
    const old = await store();
    for (let i = 0; i < 6; i++) await order(old.slug);
    await pool.query(`UPDATE shops SET free_used_at = NULL, free_used_of = NULL, status = 'suspended' WHERE account_id = $1`, [old.id]);
    await pool.query(`DELETE FROM notifications WHERE account_id = $1`, [old.id]);
    await sweep();
    expect([(await free(old.id)).free_used_at, await bell(old.id)]).toEqual([null, []]);
    await status(old.id, "active");
    mails.length = 0;
    await sweep();
    expect(await bell(old.id)).toEqual(["freeUsed"]);
    expect(sent(old, freeUsedEmail("ar", { orders: 5, days: 3 }).subject)).toBe(1);
    expect(Date.now() - (await free(old.id)).free_used_at.getTime()).toBeLessThan(60_000);
  });

  it("two orders at the same moment: both of the last ones are kept, with one date and one notice; after the days both are refused", async () => {
    const s = await store();
    for (let i = 0; i < 4; i++) await order(s.slug);
    const both = await Promise.all([order(s.slug), order(s.slug)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(await bell(s.id)).toEqual(["freeUsed"]);
    await daysAgo(s.id, 3);
    expect((await Promise.all([order(s.slug), order(s.slug)])).map((r) => r.status)).toEqual([409, 409]);
  });

  it("an old store over the number gets its days from the first time it is seen", async () => {
    const s = await store();
    for (let i = 0; i < 7; i++) await order(s.slug);
    /* as if they came before this existed */
    await pool.query(`UPDATE shops SET free_used_at = NULL, free_used_of = NULL WHERE account_id = $1`, [s.id]);
    await pool.query(`UPDATE store_orders SET created_at = now() - interval '90 days' WHERE account_id = $1`, [s.id]);
    expect((await order(s.slug)).status).toBe(200);
    expect(Date.now() - (await free(s.id)).free_used_at.getTime()).toBeLessThan(60_000);
    await pool.query(`UPDATE shops SET free_used_at = NULL, free_used_of = NULL WHERE account_id = $1`, [s.id]);
    const { planForMerchant } = await import("./plans");
    expect((await planForMerchant(s.id)).free).toMatchObject({ used: 5, total: 5, done: true, paused: false });
  });

  it("Diwan's numbers: 2 orders and 1 day; more orders later start it again", async () => {
    await setPlans({ freeOrders: 2, chooseDays: 1 });
    const s = await store();
    await order(s.slug);
    await order(s.slug);
    await daysAgo(s.id, 1);
    expect((await order(s.slug)).status).toBe(409);
    await setPlans({ freeOrders: 4, chooseDays: 1 });
    expect((await order(s.slug)).status).toBe(200);
    expect((await order(s.slug)).status).toBe(200);
    expect((await free(s.id)).free_used_of).toBe(4);
    await daysAgo(s.id, 1);
    expect((await order(s.slug)).status).toBe(409);
  });

  it("an unpaid card order doesn't count, a cancelled cash one does; a plan just past its date still sells", async () => {
    const s = await store();
    for (let i = 0; i < 5; i++) await order(s.slug);
    await pool.query(`UPDATE shops SET free_used_at = NULL, free_used_of = NULL WHERE account_id = $1`, [s.id]);
    await pool.query(`UPDATE store_orders SET payment_method = 'card', payment_status = 'test' WHERE id = (SELECT min(id) FROM store_orders WHERE account_id = $1)`, [s.id]);
    const { noteFreeUsed } = await import("./freeStart");
    expect(await noteFreeUsed(s.id)).toHaveLength(0);
    await pool.query(`UPDATE store_orders SET payment_method = 'cash', status = 'cancelled' WHERE account_id = $1`, [s.id]);
    expect(await noteFreeUsed(s.id)).toHaveLength(1);
    await daysAgo(s.id, 30);
    await pool.query(`UPDATE shops SET plan = 'basic', plan_paid_until = (now() AT TIME ZONE 'Asia/Amman')::date - 3 WHERE account_id = $1`, [s.id]);
    expect((await order(s.slug)).status).toBe(200);
  });

  it("the orders he adds by hand are kept while paused and never counted", async () => {
    const s = await store();
    const cookie = await signIn(s.id);
    for (let i = 0; i < 5; i++) await order(s.slug);
    await daysAgo(s.id, 3);
    const { POST: change } = await import("@/app/api/store/change/[kind]/[id]/route");
    const hand = { customer: "By hand", phone: "0791234567", way: "pickup", pay: "cash", lines: [{ id: 1, qty: 1 }] };
    const r = await change(req("/api/store/change/orders/nbyhand0001", "POST", { do: [{ op: "add", kind: "orders", id: "nbyhand0001", value: hand, expect: 5 }] }, cookie));
    expect(r.status).toBe(200);
    expect((await stored(s.id, "seen-orders")).length).toBe(1);
    expect((await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].n).toBe(5);
  });

  /* ---------- the limits ---------- */

  it("products: past the plan one is not added, two at once never pass the limit, a lower plan takes nothing", async () => {
    await setPlans({ plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products: 3 } } });
    const s = await store("basic", products(2));
    const cookie = await signIn(s.id);
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const change = async (op: { id: string }) => {
      const r = await POST(req(`/api/store/change/products/${op.id}`, "POST", { do: [{ kind: "products", ...op }] }, cookie));
      return { status: r.status, body: await r.json() };
    };
    const add = (name: string) => change({ op: "add", id: `n${name.padEnd(12, "0")}`, ...addOf(cleanProduct({ id: 1, name: `Oud ${name}`, price: 5, quantity: 1, kind: "standard", images: [`/media/${"a".repeat(24)}`] }) as Product) } as { id: string });
    const both = await Promise.all([add("a"), add("b")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)!.body).toMatchObject({ result: "plan", limit: 3 });
    expect(live(await stored(s.id, "seen-products"))).toBe(3);
    /* 6 products, then Basic: all stay, edits too, only a new one is refused */
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, JSON.stringify(products(6))]);
    expect((await change({ op: "set", id: "1", ...productDiff(cleanProduct(products(1)[0]) as Product, { ...(cleanProduct(products(1)[0]) as Product), price: 7 }) } as { id: string })).status).toBe(200);
    expect((await add("c")).status).toBe(409);
    expect(live(await stored(s.id, "seen-products"))).toBe(6);
    expect((await order(s.slug)).status).toBe(200);
  });

  it("the background video: refused new, kept when already there (the next-order code: store/discounts.pg.test.ts)", async () => {
    const s = await store("basic");
    const cookie = await signIn(s.id);
    const pageBackground = { kind: "video", media: `/media/${"a".repeat(24)}`, color: "" };
    const r = await save(cookie, { "seen-storefront": { pageBackground } });
    expect(r.body.planHeld).toEqual({ backgroundVideo: true });
    expect((await stored(s.id, "seen-storefront")).pageBackground.kind).toBe("none");
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
    expect((await save(cookie, { "seen-storefront": { pageBackground } })).body.planHeld).toBeUndefined();
    await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
    expect((await save(cookie, { "seen-storefront": { pageBackground, tone: "x" } })).body.planHeld).toBeUndefined();
    expect((await stored(s.id, "seen-storefront")).pageBackground.kind).toBe("video");
  });

  it("pictures: the plan's room, also with two uploads at once", async () => {
    await setPlans({ plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, pictureMb: 1 } } });
    const s = await store("basic");
    const { putMedia } = await import("./media");
    const pic = async () => sharp(randomBytes(380 * 380 * 3), { raw: { width: 380, height: 380, channels: 3 } }).png().toBuffer();
    const first = await putMedia(pool, s.id, "product", await pic());
    expect(first.ok).toBe(true);
    const size = Number((await pool.query(`SELECT sum(bytes) AS n FROM media WHERE account_id = $1`, [s.id])).rows[0].n);
    /* room for exactly one more of about this size */
    await pool.query(`UPDATE media SET bytes = $2 WHERE account_id = $1`, [s.id, 1024 * 1024 - Math.ceil(size * 1.2)]);
    const two = await Promise.all([putMedia(pool, s.id, "product", await pic()), putMedia(pool, s.id, "product", await pic())]);
    expect(two.filter((r) => r.ok)).toHaveLength(1);
    expect(two.find((r) => !r.ok)).toMatchObject({ problem: "full" });
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
    expect((await putMedia(pool, s.id, "product", await pic())).ok).toBe(true);
  });

  it("pictures: what may be sent in a day is its own answer, not a full space, and ends with the day", async () => {
    await setPlans({ plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, pictureMb: 1000 } } });
    const s = await store("basic");
    const { putMedia } = await import("./media");
    const pic = () => sharp(randomBytes(20 * 20 * 3), { raw: { width: 20, height: 20, channels: 3 } }).png().toBuffer();
    expect((await putMedia(pool, s.id, "product", await pic())).ok).toBe(true);
    await pool.query(`UPDATE media SET bytes = 250000000 WHERE account_id = $1`, [s.id]);
    expect(await putMedia(pool, s.id, "product", await pic())).toMatchObject({ ok: false, problem: "day" });
    await pool.query(`UPDATE media SET created_at = now() - interval '25 hours' WHERE account_id = $1`, [s.id]);
    expect((await putMedia(pool, s.id, "product", await pic())).ok).toBe(true);
  });

  const campaign = async (id: string) =>
    String(
      (
        await pool.query(
          `INSERT INTO store_campaigns (account_id, channel, status, subject, heading, body, audience) VALUES ($1, 'email', 'draft', 'Hello there', 'Hello', 'Some news from the store', '{"who":"all","days":0,"minOrders":0}') RETURNING id`,
          [id],
        )
      ).rows[0].id,
    );
  const buyers = async (id: string, count: number) => {
    const { seal } = await import("./crypto");
    for (let i = 0; i < count; i++)
      await pool.query(`INSERT INTO store_orders (account_id, number, subtotal, total, customer_name, customer_email, payment_method) VALUES ($1, $2, 5, 5, $3, $4, 'cash')`, [id, 9000 + i, seal("B"), seal(`b${i}-${id}@example.com`)]);
  };
  const past = (id: string, sent: number, at: string) =>
    pool.query(`INSERT INTO store_campaigns (account_id, channel, status, recipients, sent, audience, started_at) VALUES ($1, 'email', 'sent', $2, $2, '{}', ${at})`, [id, sent]);

  it("campaigns: none on Basic; one that passes what is left is refused with the numbers; two at once can't both go", async () => {
    const small = { ...PLANS_DEFAULT.plans, growth: { ...PLANS_DEFAULT.plans.growth, campaignEmails: 5 } };
    await setPlans({ plans: small });
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('campaign_limits', '{"gapDays":0}') ON CONFLICT (key) DO NOTHING`);
    const { startCampaign } = await import("./campaigns");
    const s = await store("basic");
    await buyers(s.id, 3);
    expect(await startCampaign(s.id, await campaign(s.id))).toMatchObject({ status: 403, body: { result: "plan", feature: "campaigns", plan: "growth" } });
    await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
    /* 3 sent on the last night of last month in Jordan, one second before midnight: not this month's */
    const start = `(date_trunc('month', now() AT TIME ZONE 'Asia/Amman') AT TIME ZONE 'Asia/Amman')`;
    await past(s.id, 5, `${start} - interval '1 second'`);
    const { campaignEmailsUsed } = await import("./plans");
    expect(await campaignEmailsUsed(s.id, pool)).toBe(0);
    await past(s.id, 3, start);
    expect(await campaignEmailsUsed(s.id, pool)).toBe(3);
    expect(await startCampaign(s.id, await campaign(s.id))).toMatchObject({ status: 409, body: { result: "plan-limit", limit: 5, used: 3, left: 2, asked: 3, plan: "pro" } });
    await pool.query(`UPDATE store_campaigns SET sent = 1 WHERE account_id = $1 AND started_at = ${start}`, [s.id]);
    const two = await Promise.all([startCampaign(s.id, await campaign(s.id)), startCampaign(s.id, await campaign(s.id))]);
    expect(two.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it("while the plan pauses new orders: no back-in-stock email and no campaign, nothing claimed or counted; a batch already going finishes", async () => {
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('campaign_limits', '{"gapDays":0}') ON CONFLICT (key) DO NOTHING`);
    const { startCampaign } = await import("./campaigns");
    const { backInStockSignup, notifyBackInStock, sweepBackInStock } = await import("./storeSignups");
    const { listStoreCarts } = await import("./storeCarts");
    const s = await store("growth", [{ id: 1, name: "P1", price: 5, unlimited: false, quantity: 0, kind: "physical" }]);
    await buyers(s.id, 2);
    for (const who of ["w1", "w2"]) expect((await backInStockSignup(s.slug, { email: `${who}-${s.id}@example.com`, lang: "en", product: 1 })).status).toBe(200);
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, JSON.stringify(products(1))]);
    await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES ($1, true, 1, now())`, [s.id]);
    const auto = async () => (await listStoreCarts(s.id, 30)).auto;
    expect(await auto()).toMatchObject({ on: true, closed: false, paused: false });
    const until = (days: number) => pool.query(`UPDATE shops SET plan_paid_until = (now() AT TIME ZONE 'Asia/Amman')::date - $2::int WHERE account_id = $1`, [s.id, days]);
    const signups = async () => (await pool.query(`SELECT email, claim_key, notified_at FROM store_signups WHERE account_id = $1 ORDER BY id`, [s.id])).rows;
    const press = () => notifyBackInStock(s.id, { product: 1, size: "", colour: "" });
    await until(60);
    const before = await signups();
    const draft = await campaign(s.id);
    expect(await press()).toEqual({ status: 409, body: { result: "orders-paused" } });
    expect(await signups()).toEqual(before);
    expect(before.every((r) => r.email && !r.claim_key && !r.notified_at)).toBe(true);
    expect(await startCampaign(s.id, draft)).toEqual({ status: 409, body: { result: "orders-paused" } });
    expect((await pool.query(`SELECT status, recipients FROM store_campaigns WHERE id = $1`, [draft])).rows[0]).toMatchObject({ status: "draft", recipients: 0 });
    expect((await pool.query(`SELECT count(*)::int AS n FROM store_campaign_recipients WHERE campaign_id = $1`, [draft])).rows[0].n).toBe(0);
    expect(await auto()).toMatchObject({ closed: true, paused: true });
    /* closed by himself as well: closed is what the page says */
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-maintenance', '{"on":true}')`, [s.id]);
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
    expect(await auto()).toMatchObject({ closed: true, paused: false });
    await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = 'seen-maintenance'`, [s.id]);
    await pool.query(`UPDATE shops SET paused = false WHERE account_id = $1`, [s.id]);
    /* one claimed before the pause is finished by the sweep */
    await pool.query(`UPDATE store_signups SET claim_key = 'back-in-stock:old', claimed_at = now() - interval '1 hour', key_at = now() - interval '1 hour' WHERE id = (SELECT min(id) FROM store_signups WHERE account_id = $1)`, [s.id]);
    await sweepBackInStock();
    expect((await signups()).map((r) => r.notified_at !== null)).toEqual([true, false]);
    /* paid again: both go */
    await until(-20);
    expect((await press()).status).toBe(200);
    expect((await signups()).every((r) => r.notified_at !== null)).toBe(true);
    expect((await startCampaign(s.id, draft)).status).toBe(200);
  });

  it("automatic cart reminders: none on Basic, 1 on Growth, 3 on Pro, and none while orders are paused", async () => {
    const { planRemindersSql } = await import("./plans");
    const { freePausedSql } = await import("./freeStart");
    for (const [plan, most] of [["basic", 0], ["growth", 1], ["pro", 3]] as const) {
      const s = await store(plan);
      expect((await pool.query(`SELECT ${planRemindersSql(PLANS_DEFAULT, "s")} AS n FROM shops s WHERE account_id = $1`, [s.id])).rows[0].n).toBe(most);
    }
    const s = await store();
    const paused = async () => (await pool.query(`SELECT ${freePausedSql(PLANS_DEFAULT, "s")} AS p FROM shops s WHERE account_id = $1`, [s.id])).rows[0].p === true;
    expect(await paused()).toBe(false);
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '3 days', free_used_of = 5 WHERE account_id = $1`, [s.id]);
    expect(await paused()).toBe(true);
  });

  it("automatic cart reminders on a plan without them: refused to turn on, but ones on already can be changed and turned off", async () => {
    const { saveCartAuto } = await import("./storeCarts");
    const set = { on: true, first: 1, second: 24, third: 0, items: true, message: false, text: { ar: "", en: "" }, coupon: "" };
    const row = async (id: string) => (await pool.query(`SELECT enabled, first_hours, second_hours, show_items, on_since FROM store_cart_auto WHERE account_id = $1`, [id])).rows[0];
    const s = await store("basic");
    const refused = { status: 403, body: { result: "plan", feature: "cartReminders" } };
    expect(await saveCartAuto(s.id, set)).toMatchObject(refused);
    expect(await row(s.id)).toBe(undefined);
    /* on since he had a bigger plan */
    await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, second_hours, on_since) VALUES ($1, true, 1, 48, now() - interval '5 days')`, [s.id]);
    const before = await row(s.id);
    expect((await saveCartAuto(s.id, { ...set, items: false })).status).toBe(200);
    /* the second step his plan lacks stays as it was, and the clock does not start again */
    expect(await row(s.id)).toEqual({ ...before, show_items: false });
    expect((await saveCartAuto(s.id, { ...set, on: false })).status).toBe(200);
    expect((await row(s.id)).enabled).toBe(false);
    expect(await saveCartAuto(s.id, set)).toMatchObject(refused);
  });

  it("the sweep sends a reminder on Growth, not on Basic and not while orders are paused", async () => {
    const { seal, emailKey } = await import("./crypto");
    const cart = async (id: string) => {
      await pool.query(`INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES ($1, true, 1, now() - interval '5 days')`, [id]);
      const mail = `c${id}@example.com`;
      await pool.query(`INSERT INTO store_carts (account_id, key_hash, email, email_hash, items, subtotal, updated_at) VALUES ($1, $2, $3, $4, '[{"id":1,"name":"P1","qty":1,"price":5}]', 5, now() - interval '3 hours')`, [id, `k${id}`, seal(mail), emailKey(mail)]);
    };
    const [basic, growth, paused] = [await store("basic"), await store("growth"), await store()];
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '4 days', free_used_of = 5 WHERE account_id = $1`, [paused.id]);
    for (const s of [basic, growth, paused]) await cart(s.id);
    await (await import("./storeCarts")).sweepCartReminders();
    const sent = async (id: string) => (await pool.query(`SELECT reminders FROM store_carts WHERE account_id = $1`, [id])).rows[0].reminders;
    expect([await sent(basic.id), await sent(growth.id), await sent(paused.id)]).toEqual([0, 1, 0]);
  });

  it("routes a plan closes: Instagram, own domain, back in stock, report files, history and busiest times", async () => {
    const s = await store("basic");
    const cookie = await signIn(s.id);
    const { igCall } = await import("@/app/api/instagram/guard");
    const ig = (await igCall(req("/api/instagram/posts", "POST", {}, cookie), null)) as NextResponse;
    expect({ status: ig.status, body: await ig.json() }).toMatchObject({ status: 403, body: { result: "plan", feature: "instagram" } });
    const domain = await import("@/app/api/shop/domain/route");
    const d = await domain.PUT(req("/api/shop/domain", "PUT", { domain: "example.com" }, cookie));
    expect(await d.json()).toMatchObject({ result: "plan", feature: "ownDomain", plan: "growth" });
    const { notifyBackInStock } = await import("./storeSignups");
    expect(await notifyBackInStock(s.id, { product: 1, size: "", colour: "" })).toMatchObject({ status: 403, body: { feature: "backInStock" } });
    const months = await import("@/app/api/closed-months/route");
    const old = await months.GET(req(`/api/closed-months?period=${encodeURIComponent(JSON.stringify({ kind: "month", year: 2025, month: 1 }))}&part=figures&lang=en`, "GET", undefined, cookie));
    expect({ status: old.status, body: await old.json() }).toMatchObject({ status: 403, body: { feature: "reportHistory" } });
    await pool.query(`UPDATE shops SET plan = 'pro' WHERE account_id = $1`, [s.id]);
    const period = encodeURIComponent(JSON.stringify({ kind: "month", year: 2025, month: 1 }));
    expect((await months.GET(req(`/api/closed-months?period=${period}&part=figures&lang=en`, "GET", undefined, cookie))).status).toBe(200);
    await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
    const [year, month] = (await import("@/components/jordanTime")).storeToday().split("-").map(Number);
    const now = encodeURIComponent(JSON.stringify({ kind: "month", year, month }));
    const file = await months.GET(req(`/api/closed-months?period=${now}&part=file&section=0&lang=en`, "GET", undefined, cookie));
    expect({ status: file.status, body: await file.json() }).toMatchObject({ status: 403, body: { feature: "reportFiles" } });
    const visits = await import("@/app/api/visits/route");
    expect((await visits.GET(req("/api/visits", "GET", undefined, cookie))).status).toBe(200);
  });

  it("Instagram switched off in Diwan: the account connected before still shows and can be disconnected, nothing else opens", async () => {
    const s = await store("pro");
    const cookie = await signIn(s.id);
    await pool.query(`INSERT INTO instagram_links (account_id, token, ig_user_id, username) VALUES ($1, 'none', '1', 'myshop')`, [s.id]);
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('instagram_import', '{"on":false,"maxPosts":50}') ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
    try {
      const ig = await import("@/app/api/instagram/route");
      const status = async () => (await ig.GET(req("/api/instagram", "GET", undefined, cookie))).json();
      expect(await status()).toMatchObject({ on: false, connected: true, username: "myshop", login: false });
      const { igCall } = await import("@/app/api/instagram/guard");
      for (const method of ["GET", "POST"]) {
        const shut = (await igCall(req("/api/instagram/posts", method, method === "GET" ? undefined : {}, cookie), null)) as NextResponse;
        expect({ status: shut.status, body: await shut.json() }).toMatchObject({ status: 403, body: { result: "off" } });
      }
      expect((await ig.DELETE(req("/api/instagram", "DELETE", undefined, cookie))).status).toBe(200);
      expect(await status()).toMatchObject({ on: false, connected: false });
      expect(await status()).not.toHaveProperty("username");
    } finally {
      await pool.query(`DELETE FROM platform_settings WHERE key = 'instagram_import'`);
    }
  });

  it("Instagram: only the posts that fit the plan are added", async () => {
    await setPlans({ plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products: 2 }, growth: { ...PLANS_DEFAULT.plans.growth, products: 3 } } });
    const s = await store("growth", products(2));
    const { importPosts, rememberPosts } = await import("./instagram");
    const ids = ["17900000000000001", "17900000000000002"];
    rememberPosts(s.id, ids.map((id) => ({ id, caption: "A candle 5 JD", pictures: [`https://scontent.cdninstagram.com/${id}.png`], permalink: "", type: "IMAGE", at: Date.now() })) as never);
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(new Uint8Array(await sharp({ create: { width: 40 + ++n % 50, height: 40, channels: 3, background: "#ae72ff" } }).png().toBuffer()), { headers: { "content-type": "image/png" } }));
    try {
      let next = 100;
      const r = await importPosts(pool, s.id, "IG-test", ids, { lang: "en", created: () => ++next });
      expect(r.added).toHaveLength(1);
      expect(r.failed).toEqual([{ id: ids[1], why: "plan" }]);
      expect(live(await stored(s.id, "seen-products"))).toBe(3);
      /* no picture is fetched or kept for a post past the plan */
      expect(fetched).toHaveBeenCalledTimes(1);
      const again = await importPosts(pool, s.id, "IG-test", ids, { lang: "en", created: () => ++next });
      expect(again).toEqual({ added: [], skipped: [ids[0]], failed: [{ id: ids[1], why: "plan" }] });
      expect(fetched).toHaveBeenCalledTimes(1);
      expect((await pool.query(`SELECT count(*)::int AS n FROM media WHERE account_id = $1`, [s.id])).rows[0].n).toBe(1);
    } finally {
      fetched.mockRestore();
    }
  });

  /* ---------- Diwan ---------- */

  it("Diwan: signed out is refused, the password is asked, a change made meanwhile is refused, and the log has it", async () => {
    const s = await store();
    const { POST } = await import("@/app/api/diwan/shops/[id]/plan/route");
    const { GET } = await import("@/app/api/diwan/plans/route");
    const ctx = { params: Promise.resolve({ id: s.id }) };
    const change = (body: object, cookie: string) => POST(req(`/api/diwan/shops/${s.id}/plan`, "POST", body, cookie), ctx);
    const good = { plan: "growth", paidUntil: "2027-01-22", was: { plan: null, paidUntil: null }, myPassword: PASSWORD };
    expect((await change(good, "")).status).toBe(401);
    expect((await GET(req("/api/diwan/plans"))).status).toBe(401);
    /* a merchant's session is not staff */
    const merchant = await signIn(s.id);
    expect((await change(good, merchant)).status).toBe(401);
    expect((await GET(req("/api/diwan/plans", "GET", undefined, merchant))).status).toBe(401);
    const wrong = await change({ ...good, myPassword: "nope" }, staffCookie);
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    expect((await pool.query(`SELECT plan FROM shops WHERE account_id = $1`, [s.id])).rows[0].plan).toBe(null);
    expect((await change(good, staffCookie)).status).toBe(200);
    expect((await change({ ...good, plan: "pro" }, staffCookie)).status).toBe(409);
    const log = await pool.query(`SELECT meta FROM audit_log WHERE action = 'shop.plan' AND target_id = $1`, [s.id]);
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0].meta).toMatchObject({ before: { plan: null }, after: { plan: "growth", paidUntil: "2027-01-22" } });
    const shop = await import("@/app/api/diwan/shops/[id]/route");
    const page = await (await shop.GET(req(`/api/diwan/shops/${s.id}`, "GET", undefined, staffCookie), ctx)).json();
    expect(page.planHistory.count).toBe(1);
  });

  it("Diwan: a payment recorded with months extends paid until, in one step with the plan", async () => {
    const s = await store("basic");
    const { POST } = await import("@/app/api/diwan/shops/[id]/payments/route");
    const ctx = { params: Promise.resolve({ id: s.id }) };
    const today = (await pool.query(`SELECT (now() AT TIME ZONE 'Asia/Amman')::date::text AS d`)).rows[0].d;
    const pay = { amount: "19.99", method: "cliq", paidOn: today, months: 1, plan: "growth", was: { plan: "basic", paidUntil: null }, myPassword: PASSWORD };
    expect((await POST(req(`/api/diwan/shops/${s.id}/payments`, "POST", pay), ctx)).status).toBe(401);
    const r = await POST(req(`/api/diwan/shops/${s.id}/payments`, "POST", pay, staffCookie), ctx);
    expect({ status: r.status, body: await r.json() }).toMatchObject({ status: 200 });
    const { extendPaidUntil } = await import("@/components/plans");
    expect((await pool.query(`SELECT plan, plan_paid_until::text AS until FROM shops WHERE account_id = $1`, [s.id])).rows[0]).toEqual({ plan: "growth", until: extendPaidUntil(null, 1, today) });
    expect((await pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'shop.plan' AND target_id = $1`, [s.id])).rows[0].n).toBe(1);
  });

  it("Diwan: the plans' settings are staff only and refused when they can't be right", async () => {
    const { PUT } = await import("@/app/api/diwan/settings/route");
    const send = (value: unknown, cookie: string) => PUT(req("/api/diwan/settings", "PUT", { key: "plans", value, was: PLANS_DEFAULT }, cookie));
    const next = { ...PLANS_DEFAULT, freeOrders: 7, features: { ...PLANS_DEFAULT.features, instagram: "basic" } };
    expect((await send(next, "")).status).toBe(401);
    expect((await send({ ...next, chooseDays: 0 }, staffCookie)).status).toBe(400);
    expect((await send(next, staffCookie)).status).toBe(200);
    const { readSetting } = await import("./settings");
    expect(await readSetting("plans")).toEqual(next);
  });

  it("Diwan's Plans page: paused stores by when their orders paused, free start and paid plan together, with the setting's days", async () => {
    const { GET } = await import("@/app/api/diwan/plans/route");
    const name = `pausedsort${++n}`;
    const made: Record<string, string> = {};
    for (const [k, plan] of [["free1", null], ["paid2", "growth"], ["free4", null], ["paid60", "basic"]] as const) {
      made[k] = (await store(plan)).id;
      await pool.query(`UPDATE shops SET name = $2 WHERE account_id = $1`, [made[k], `${name} ${k}`]);
    }
    const order4 = async () => {
      const j = await (await GET(req(`/api/diwan/plans?state=paused&q=${name}`, "GET", undefined, staffCookie))).json();
      return j.rows.map((r: { id: string }) => Object.keys(made).find((k) => made[k] === String(r.id)));
    };
    /* paused 1 and 4 days ago (3 days to choose); paid plans late for 7 days, then paused 2 and 60 days ago */
    const freeAt = (k: string, d: number) => pool.query(`UPDATE shops SET free_used_at = now() - make_interval(days => $2), free_used_of = 5 WHERE account_id = $1`, [made[k], d]);
    const paidTo = (k: string, d: number) => pool.query(`UPDATE shops SET plan_paid_until = (now() AT TIME ZONE 'Asia/Amman')::date - $2::int WHERE account_id = $1`, [made[k], d]);
    await freeAt("free1", 4);
    await freeAt("free4", 7);
    await paidTo("paid2", 10);
    await paidTo("paid60", 68);
    expect(await order4()).toEqual(["paid60", "free4", "paid2", "free1"]);
    /* no late days and 1 day to choose: the paid ones paused 7 days earlier, the free ones 2 */
    await setPlans({ graceDays: 0, chooseDays: 1 });
    expect(await order4()).toEqual(["paid60", "paid2", "free4", "free1"]);
  });

  it("Diwan's Plans page: each store in its state only", async () => {
    const { GET } = await import("@/app/api/diwan/plans/route");
    const ids: Record<string, string> = {};
    ids.free = (await store()).id;
    ids.choosing = (await store()).id;
    ids.paused = (await store()).id;
    for (const p of ["basic", "growth", "pro"] as const) ids[p] = (await store(p)).id;
    ids.overdue = (await store("growth")).id;
    await pool.query(`UPDATE shops SET free_used_at = now(), free_used_of = 5 WHERE account_id = $1`, [ids.choosing]);
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '3 days', free_used_of = 5 WHERE account_id = $1`, [ids.paused]);
    await pool.query(`UPDATE shops SET plan_paid_until = (now() AT TIME ZONE 'Asia/Amman')::date - 3 WHERE account_id = $1`, [ids.overdue]);
    const inState = async (state: string) => {
      const out: string[] = [];
      for (let page = 1, pages = 1; page <= pages; page++) {
        const j = await (await GET(req(`/api/diwan/plans?state=${state}&page=${page}`, "GET", undefined, staffCookie))).json();
        pages = j.pages;
        out.push(...j.rows.map((r: { id: string }) => String(r.id)));
      }
      return Object.keys(ids).filter((k) => out.includes(ids[k]));
    };
    expect(await inState("free")).toEqual(["free"]);
    expect(await inState("choosing")).toEqual(["choosing"]);
    expect(await inState("paused")).toEqual(["paused"]);
    expect(await inState("basic")).toEqual(["basic"]);
    expect(await inState("growth")).toEqual(["growth", "overdue"]);
    expect(await inState("overdue")).toEqual(["overdue"]);
    expect(await inState("")).toEqual(Object.keys(ids));
  });

  it("a suspended store whose free orders ran out unsaid is listed where its badge says", async () => {
    const plans = (await import("@/app/api/diwan/plans/route")).GET;
    const shops = (await import("@/app/api/diwan/shops/route")).GET;
    const s = await store();
    for (let i = 0; i < 4; i++) expect((await order(s.slug)).status).toBe(200);
    const listed = async (route: typeof plans, path: string) => {
      const j = await (await route(req(`${path}&q=${s.slug}`, "GET", undefined, staffCookie), { params: Promise.resolve({}) })).json();
      return { n: j.total as number, rows: j.rows as { state?: string; free: { done: boolean } }[] };
    };
    const where = async () => {
      const out: string[] = [];
      for (const state of ["free", "choosing", "paused"]) {
        const [a, b] = [await listed(plans, `/api/diwan/plans?state=${state}`), await listed(shops, `/api/diwan/shops?plan=${state}`)];
        expect([a.n, b.n]).toEqual([a.rows.length, a.n]);
        if (a.n) out.push(state, String(a.rows[0].state));
      }
      return out;
    };
    expect(await where()).toEqual(["free", "free"]);
    /* the 5th order came as it was suspended: nothing is saved on the shop while it is closed */
    expect((await order(s.slug)).status).toBe(200);
    await pool.query(`UPDATE shops SET status = 'suspended', free_used_at = NULL, free_used_of = NULL WHERE account_id = $1`, [s.id]);
    expect(await where()).toEqual(["choosing", "choosing"]);
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '3 days', free_used_of = 5 WHERE account_id = $1`, [s.id]);
    expect(await where()).toEqual(["paused", "paused"]);
    /* more free orders from Diwan than it used: it has some left again */
    await setPlans({ freeOrders: 8 });
    expect(await where()).toEqual(["free", "free"]);
  });

  it("a ticket from a store given Pro is marked High and first; the free start's isn't", async () => {
    const { POST } = await import("@/app/api/tickets/route");
    const one = async (plan: PlanId | null) => {
      const s = await store(plan);
      const r = await POST(req("/api/tickets", "POST", { category: 1, subject: "Help me please", message: "A question about my store and its plan.", kind: "support" }, await signIn(s.id)));
      expect(r.status).toBe(200);
      return (await pool.query(`SELECT priority, plan_priority FROM tickets WHERE account_id = $1`, [s.id])).rows[0];
    };
    expect(await one("pro")).toEqual({ priority: "high", plan_priority: true });
    expect(await one("growth")).toMatchObject({ plan_priority: false });
    expect(await one(null)).toMatchObject({ plan_priority: false });
  });
});
