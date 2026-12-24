/* A plan near and past its last paid day (server/planRenewals.ts), on a real Postgres. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_renewals_test npx vitest run server/planRenewals.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanPlans, PLANS_DEFAULT, renewalOf, type PlanId, type PlansSetting } from "@/components/plans";
import { storeToday } from "@/components/jordanTime";

const mails = vi.hoisted(() => [] as { subject: string }[]);
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: { subject: string }) => void mails.push(e),
  sendEmailSoon: (e: { subject: string }) => void mails.push(e),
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

describe.skipIf(!ok)("plan renewals on a local Postgres", () => {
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
    const slug = `shop-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $3, 9, true, $4)
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $3, published = true, plan = $4`,
      [id, slug, slug, plan],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", list], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug };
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

  const bell = async (id: string) => (await pool.query(`SELECT kind, params FROM notifications WHERE account_id = $1 AND kind LIKE 'plan%' ORDER BY id`, [id])).rows as { kind: string; params: Record<string, unknown> }[];
  const kinds = async (id: string) => (await bell(id)).map((r) => (r.kind === "planEnding" ? `${r.kind} ${r.params.days}` : r.kind));
  const paidTo = (id: string, until: string | null) => pool.query(`UPDATE shops SET plan_paid_until = $2::date WHERE account_id = $1`, [id, until]);
  const plus = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
  const real = (k: number) => plus(storeToday(), k);
  /* `h` o'clock in Jordan (UTC+3) on a day */
  const at = (d: string, h: number, m = 0) => new Date(Date.parse(`${d}T00:00:00Z`) + (h - 3) * 3_600_000 + m * 60_000);
  const sweep = async (now: Date) => (await import("./planRenewals")).sweepRenewals(now);
  const UNTIL = "2031-05-10";

  it("tells him every day from 3 days before, in the morning, once however many sweep; then late, quiet days, the last 3, and the pause", async () => {
    const s = await store("growth");
    await paidTo(s.id, UNTIL);
    const want: string[] = [];
    const say: Record<number, string> = { [-3]: "planEnding 3", [-2]: "planEnding 2", [-1]: "planEnding 1", 0: "planEnding 0", 1: "planLate", 5: "planLate", 6: "planLate", 7: "planLate" };
    for (let d = -4; d <= 7; d++) {
      const day = plus(UNTIL, d);
      await sweep(at(day, 0, 5));
      await sweep(at(day, 8, 59));
      expect(await kinds(s.id)).toEqual(want);
      await Promise.all([sweep(at(day, 9)), sweep(at(day, 9)), sweep(at(day, 9))]);
      await sweep(at(day, 23, 50));
      if (say[d]) want.push(say[d]);
      expect(await kinds(s.id)).toEqual(want);
    }
    /* the pause is told when it happens, at any hour, once */
    await Promise.all([sweep(at(plus(UNTIL, 8), 0, 1)), sweep(at(plus(UNTIL, 8), 0, 1))]);
    await sweep(at(plus(UNTIL, 8), 12));
    await sweep(at(plus(UNTIL, 60), 12));
    expect(await kinds(s.id)).toEqual([...want, "planPaused"]);
    expect((await bell(s.id))[0].params).toEqual({ plan: "growth", days: 3, until: UNTIL, stops: plus(UNTIL, 8) });
  });

  it("each notice is emailed", async () => {
    const s = await store("pro");
    await paidTo(s.id, "2032-03-10");
    mails.length = 0;
    await sweep(at("2032-03-08", 10));
    const { sendQueuedNotices } = await import("./notify");
    await sendQueuedNotices();
    const mine = () => mails.filter((m) => /بعد يومين|in 2 days/.test(m.subject)).length;
    expect(mine()).toBe(1);
    await sweep(at("2032-03-08", 11));
    await sendQueuedNotices();
    expect(mine()).toBe(1);
  }, 30_000);

  it("a payment recorded before the email goes: the email is dropped", async () => {
    const s = await store("pro");
    await paidTo(s.id, "2032-04-10");
    await sweep(at("2032-04-08", 10));
    await paidTo(s.id, "2032-05-10");
    mails.length = 0;
    await (await import("./notify")).sendQueuedNotices();
    expect(mails.filter((m) => /بعد يومين|in 2 days/.test(m.subject))).toEqual([]);
    expect(await kinds(s.id)).toEqual(["planEnding 2"]);
  }, 30_000);

  it("\"notice\" and \"basic\": told once that it ended, never paused", async () => {
    for (const overdue of ["notice", "basic"] as const) {
      await setPlans({ overdue });
      const s = await store("pro");
      await paidTo(s.id, UNTIL);
      for (const d of [1, 2, 6, 8, 40]) await sweep(at(plus(UNTIL, d), 10));
      expect(await kinds(s.id)).toEqual(["planLate"]);
      expect((await bell(s.id))[0].params).not.toHaveProperty("stops");
      await paidTo(s.id, real(-60));
      expect((await order(s.slug)).status).toBe(200);
    }
  });

  it("no paid date, no plan or a suspended store: nothing is told", async () => {
    const [noDate, noPlan, stopped] = [await store("pro"), await store(null), await store("pro")];
    await paidTo(noPlan.id, UNTIL);
    await paidTo(stopped.id, UNTIL);
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [stopped.id]);
    for (const d of [-1, 1, 9]) await sweep(at(plus(UNTIL, d), 10));
    for (const s of [noDate, noPlan, stopped]) expect(await kinds(s.id)).toEqual([]);
    expect((await order(noDate.slug)).status).toBe(200);
  });

  it("a payment that moves the date stops it, and the next end warns again", async () => {
    const s = await store("basic");
    await paidTo(s.id, UNTIL);
    await sweep(at(plus(UNTIL, -1), 10));
    await sweep(at(plus(UNTIL, 9), 10));
    const next = "2031-06-10";
    await paidTo(s.id, next);
    await sweep(at(plus(UNTIL, 10), 10));
    expect(await kinds(s.id)).toEqual(["planEnding 1", "planPaused"]);
    await sweep(at(plus(next, -1), 10));
    await sweep(at(plus(next, 8), 1));
    expect(await kinds(s.id)).toEqual(["planEnding 1", "planPaused", "planEnding 1", "planPaused"]);
  });

  it("orders come in for 7 days after the paid day, then are refused; the store page says so; a later date starts them again", async () => {
    const { publicStore } = await import("./publicStore");
    const paused = async (slug: string) => ((await publicStore(slug)) as { ordersPaused?: boolean }).ordersPaused === true;
    const s = await store("growth");
    for (const k of [2, 0, -1, -7]) {
      await paidTo(s.id, real(k));
      expect((await order(s.slug)).status).toBe(200);
      expect(await paused(s.slug)).toBe(false);
    }
    await paidTo(s.id, real(-8));
    const count = async () => (await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1`, [s.id])).rows[0].n;
    const before = await count();
    expect(await order(s.slug)).toEqual({ status: 409, body: { result: "orders-paused" } });
    expect(await count()).toBe(before);
    expect(await paused(s.slug)).toBe(true);
    /* what he adds himself still goes in */
    const cookie = await signIn(s.id);
    const { POST: change } = await import("@/app/api/store/change/[kind]/[id]/route");
    const mine = { customer: "By hand", phone: "0791234567", way: "pickup", pay: "cash", lines: [{ id: 1, qty: 1 }] };
    const res = await change(req("/api/store/change/orders/nbyhand0001", "POST", { do: [{ op: "add", kind: "orders", id: "nbyhand0001", value: mine, expect: 5 }] }, cookie));
    expect(res.status).toBe(200);
    expect((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-orders'`, [s.id])).rows[0].value).toContain("By hand");
    /* Diwan records that he paid */
    const { POST } = await import("@/app/api/diwan/shops/[id]/plan/route");
    const paid = await POST(req(`/api/diwan/shops/${s.id}/plan`, "POST", { plan: "growth", paidUntil: real(30), was: { plan: "growth", paidUntil: real(-8) }, myPassword: PASSWORD }, staffCookie), { params: Promise.resolve({ id: s.id }) });
    expect(paid.status).toBe(200);
    expect((await order(s.slug)).status).toBe(200);
    expect(await paused(s.slug)).toBe(false);
  });

  it("the SQL rules agree with the pages' rule on every day, and Diwan's lists follow them", async () => {
    const { ordersPausedSql, planEndingSql } = await import("./planRenewals");
    const { GET } = await import("@/app/api/diwan/plans/route");
    const s = await store("pro");
    const settings: PlansSetting[] = [PLANS_DEFAULT, { ...PLANS_DEFAULT, warnDays: 10, graceDays: 0 }, { ...PLANS_DEFAULT, overdue: "notice" }, { ...PLANS_DEFAULT, overdue: "basic", warnDays: 1 }];
    for (const set of settings) {
      expect(cleanPlans(set)).toEqual(set);
      for (const until of [null, ...Array.from({ length: 26 }, (_, i) => real(i - 13))]) {
        await paidTo(s.id, until);
        const { rows } = await pool.query(`SELECT ${ordersPausedSql(set, "s")} AS p, ${planEndingSql(set, "s")} AS e FROM shops s WHERE account_id = $1`, [s.id]);
        const r = renewalOf(set, { plan: "pro", since: null, paidUntil: until }, storeToday());
        expect([until, rows[0].p, rows[0].e]).toEqual([until, r?.state === "paused", r?.state === "ending"]);
      }
    }
    const listed = async (state: string) => {
      const res = await GET(req(`/api/diwan/plans?state=${state}&q=${s.slug}`, "GET", undefined, staffCookie), undefined as never);
      return ((await res.json()) as { rows: { id: string; state: string }[] }).rows.filter((x) => String(x.id) === s.id).map((x) => x.state);
    };
    const all = async () => [await listed("ending"), await listed("overdue"), await listed("paused")];
    await paidTo(s.id, real(2));
    expect(await all()).toEqual([["pro"], [], []]);
    await paidTo(s.id, real(-3));
    expect(await all()).toEqual([[], ["pro"], []]);
    await paidTo(s.id, real(-8));
    expect(await all()).toEqual([[], ["paused"], ["paused"]]);
  });
});

describe("the renewal emails", () => {
  it("say every case in both languages, with no gap and no long dash", async () => {
    const w = await import("./emailWords");
    for (const lang of ["ar", "en"] as const)
      for (const stops of [null, "2027-01-18"])
        for (const plan of ["basic", "growth", "pro", "?"]) {
          const all = [
            ...[0, 1, 2, 3, 11].map((days) => w.planEndingEmail(lang, { plan, days, until: "2027-01-10", stops })),
            w.planLateEmail(lang, { plan, until: "2027-01-10", stops }),
            w.planPausedEmail(lang, { plan }),
          ];
          for (const e of all) expect(JSON.stringify(e)).not.toMatch(/undefined|null|NaN|Invalid|[\u2013\u2014]/);
        }
  });
});
