/* Two staff saving the same thing in Diwan, and a save sent again after a lost answer, on a real Postgres: payments with
   the store's plan, the platform settings, the ready answers and the unsubscribe page. It writes rows, so it runs only with
   LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_saves_test npx vitest run server/diwanSaves.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { extendPaidUntil, PLANS_DEFAULT } from "@/components/plans";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => false,
  sendEmail: async () => undefined,
  sendEmailSoon: () => undefined,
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
const PASSWORD = "Saves-test-1!";

describe.skipIf(!ok)("two staff saving the same thing", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let ipN = 0;
  const req = (path: string, method = "GET", body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.2.0.${++ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const read = async (r: Response) => ({ status: r.status, body: await r.json() });
  const store = async (plan: string | null = null, until: string | null = null) => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`d${k}@example.test`, `+9627${k}`])).rows[0].id);
    await pool.query(
      `INSERT INTO shops (account_id, name, plan, plan_paid_until) VALUES ($1, 'S', $2, $3) ON CONFLICT (account_id) DO UPDATE SET plan = $2, plan_paid_until = $3`,
      [id, plan, until],
    );
    return id;
  };
  const planOf = async (id: string) => (await pool.query(`SELECT plan, plan_paid_until::text AS until FROM shops WHERE account_id = $1`, [id])).rows[0];
  const payments = async (id: string) => (await pool.query(`SELECT count(*)::int AS n FROM payments WHERE account_id = $1`, [id])).rows[0].n;
  let today = "";
  let keyN = 0;
  const key = () => `payment-key-${String(++keyN).padStart(12, "0")}`;
  const pay = async (id: string, more: object) => {
    const { POST } = await import("@/app/api/diwan/shops/[id]/payments/route");
    return read(await POST(req(`/api/diwan/shops/${id}/payments`, "POST", { amount: "9.99", method: "cliq", paidOn: today, key: key(), myPassword: PASSWORD, ...more }), { params: Promise.resolve({ id }) }));
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`w${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    today = (await pool.query(`SELECT (now() AT TIME ZONE 'Asia/Amman')::date::text AS d`)).rows[0].d;
  }, 60_000);

  it("two owners taking access away at the same moment: both are answered, and somebody can still sign in", async () => {
    const { PATCH } = await import("@/app/api/diwan/staff/[id]/route");
    const member = async () => String((await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'M', 'owner', 'none') RETURNING id`, [`m${++n}@example.test`])).rows[0].id);
    const set = async (id: string, active: boolean) => (await read(await PATCH(req(`/api/diwan/staff/${id}`, "PATCH", { action: "active", active, reason: "test", myPassword: PASSWORD }), { params: Promise.resolve({ id }) }))).status;
    for (let i = 0; i < 6; i++) {
      const [a, b] = [await member(), await member()];
      expect(await Promise.all([set(b, false), set(a, false)])).toEqual([200, 200]);
      expect((await pool.query(`SELECT active FROM staff WHERE id = ANY($1::bigint[])`, [[a, b]])).rows).toEqual([{ active: false }, { active: false }]);
      expect(await set(a, true)).toBe(200);
      expect(await set(a, false)).toBe(200);
    }
  }, 30_000);

  it("a payment from a page opened before the plan changed saves nothing", async () => {
    const id = await store("pro", null);
    const r = await pay(id, { months: 1, plan: "basic", was: { plan: "basic", paidUntil: null } });
    expect(r).toMatchObject({ status: 409, body: { result: "changed", plan: "pro" } });
    expect(await planOf(id)).toEqual({ plan: "pro", until: null });
    expect(await payments(id)).toBe(0);
    /* a page from before `was` was sent is refused too, never taken as right */
    expect((await pay(id, { months: 1, plan: "basic" })).status).toBe(409);
    /* a payment that moves nothing needs no `was` */
    expect((await pay(id, { months: 0 })).status).toBe(200);
  });

  it("two staff recording the same payment at once: one is kept", async () => {
    const id = await store("basic");
    const was = { plan: "basic", paidUntil: null };
    const both = await Promise.all([pay(id, { months: 1, plan: "basic", was }), pay(id, { months: 1, plan: "basic", was })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await payments(id)).toBe(1);
    expect(await planOf(id)).toEqual({ plan: "basic", until: extendPaidUntil(null, 1, today) });
  });

  it("the same press sent again is ok; with other months or another plan it says the first is saved", async () => {
    const id = await store("basic");
    const first = { months: 1, plan: "basic", was: { plan: "basic", paidUntil: null }, key: key() };
    expect((await pay(id, first)).body).toEqual({ result: "ok" });
    expect((await pay(id, first)).body).toEqual({ result: "ok" });
    expect(await pay(id, { ...first, months: 3 })).toMatchObject({ status: 409, body: { result: "key-used", about: "plan" } });
    expect(await pay(id, { ...first, plan: "growth" })).toMatchObject({ status: 409, body: { result: "key-used", about: "plan" } });
    const other = await pay(id, { ...first, amount: "19.99" });
    expect(other).toEqual({ status: 409, body: { result: "key-used" } });
    expect(await payments(id)).toBe(1);
    expect(await planOf(id)).toEqual({ plan: "basic", until: extendPaidUntil(null, 1, today) });
    /* a payment saved before its months were kept */
    await pool.query(`UPDATE payments SET months = NULL, plan = NULL WHERE account_id = $1`, [id]);
    expect((await pay(id, first)).body).toEqual({ result: "ok" });
  });

  it("monthly payments keep the plan's day of the month; a date set by hand sets it anew", async () => {
    const row = async (id: string) => (await pool.query(`SELECT plan_paid_until::text AS until, plan_day AS day FROM shops WHERE account_id = $1`, [id])).rows[0];
    const setPlan = async (id: string, plan: string | null, paidUntil: string | null, was: object) => {
      const { POST } = await import("@/app/api/diwan/shops/[id]/plan/route");
      return read(await POST(req(`/api/diwan/shops/${id}/plan`, "POST", { plan, paidUntil, was, myPassword: PASSWORD }), { params: Promise.resolve({ id }) }));
    };
    const id = await store(null);
    const none = { plan: null, paidUntil: null };
    expect((await setPlan(id, "basic", "2099-01-31", none)).status).toBe(200);
    expect(await row(id)).toEqual({ until: "2099-01-31", day: 31 });
    let last: object = {};
    for (const [from, to] of [["2099-01-31", "2099-02-28"], ["2099-02-28", "2099-03-31"], ["2099-03-31", "2099-04-30"]]) {
      last = { months: 1, plan: "basic", was: { plan: "basic", paidUntil: from }, until: to, reference: to, key: key() };
      expect((await pay(id, last)).body).toEqual({ result: "ok" });
      expect(await row(id)).toEqual({ until: to, day: 31 });
    }
    /* the same press again moves nothing */
    expect((await pay(id, last)).body).toEqual({ result: "ok" });
    expect(await row(id)).toEqual({ until: "2099-04-30", day: 31 });
    /* the form showed another date than this payment gives: nothing saved */
    expect(await pay(id, { months: 1, plan: "basic", was: { plan: "basic", paidUntil: "2099-04-30" }, until: "2099-05-30" })).toMatchObject({ status: 409, body: { result: "changed" } });
    expect(await payments(id)).toBe(3);
    /* only the plan changed: the day stays; another date: its own day; no plan: none */
    await setPlan(id, "growth", "2099-04-30", { plan: "basic", paidUntil: "2099-04-30" });
    expect(await row(id)).toEqual({ until: "2099-04-30", day: 31 });
    await setPlan(id, "growth", "2099-02-28", { plan: "growth", paidUntil: "2099-04-30" });
    expect(await row(id)).toEqual({ until: "2099-02-28", day: 28 });
    await setPlan(id, null, null, { plan: "growth", paidUntil: "2099-02-28" });
    expect(await row(id)).toEqual({ until: null, day: null });
    /* late: from today, with today's day; an older row with no day saved: its date's own */
    const late = await store("basic", "2020-01-31");
    await pool.query(`UPDATE shops SET plan_day = 31 WHERE account_id = $1`, [late]);
    await pay(late, { months: 1, plan: "basic", was: { plan: "basic", paidUntil: "2020-01-31" } });
    expect(await row(late)).toEqual({ until: extendPaidUntil(null, 1, today), day: Number(today.slice(8)) });
    const old = await store("basic", "2099-02-28");
    await pay(old, { months: 1, plan: "basic", was: { plan: "basic", paidUntil: "2099-02-28" } });
    expect(await row(old)).toEqual({ until: "2099-03-28", day: 28 });
  });

  it("a store's page says where its free start would stand without its plan", async () => {
    const { GET } = await import("@/app/api/diwan/shops/[id]/route");
    const get = async (id: string) => (await read(await GET(req(`/api/diwan/shops/${id}`), { params: Promise.resolve({ id }) }))).body.noPlan;
    const used = await store("basic");
    await pool.query(`UPDATE shops SET free_used_at = now() - interval '40 days', free_used_of = 5 WHERE account_id = $1`, [used]);
    expect(await get(used)).toMatchObject({ done: true, paused: true });
    expect(await get(await store("basic"))).toMatchObject({ done: false, paused: false });
    expect(await get(await store(null))).toBe(null);
  });

  const put = async (body: object) => {
    const { PUT } = await import("@/app/api/diwan/settings/route");
    return read(await PUT(req("/api/diwan/settings", "PUT", body), { params: Promise.resolve({}) } as never));
  };
  const saved = async (k: string) => (await pool.query(`SELECT value FROM platform_settings WHERE key = $1`, [k])).rows[0]?.value;
  const logged = async (k: string) => (await pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'settings.change' AND target_id = $1`, [k])).rows[0].n;

  it("a settings card opened before another save is refused and gets the newer value", async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`);
    const was = PLANS_DEFAULT;
    const a = { ...was, freeOrders: 7 };
    const b = { ...was, chooseDays: 4 };
    const both = await Promise.all([put({ key: "plans", value: a, was }), put({ key: "plans", value: b, was })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    const lost = both.find((x) => x.status === 409)!;
    expect(lost?.body).toMatchObject({ result: "changed", by: "Staff" });
    expect(await saved("plans")).toEqual(lost.body.value);
    /* on top of the newer value it is saved */
    const last = { ...lost.body.value, warnDays: 2 };
    expect((await put({ key: "plans", value: last, was: lost.body.value })).status).toBe(200);
    /* the same save sent again after a lost answer: ok, with no second line in the log */
    const lines = await logged("plans");
    expect(await put({ key: "plans", value: last, was: lost.body.value })).toMatchObject({ status: 200, body: { result: "ok" } });
    expect(await logged("plans")).toBe(lines);
    /* no `was` at all is refused, and a refused save leaves no row behind */
    expect((await put({ key: "plans", value: a })).status).toBe(409);
    await pool.query(`DELETE FROM platform_settings WHERE key = 'plans'`);
    expect((await put({ key: "plans", value: a, was: b })).status).toBe(409);
    expect(await saved("plans")).toBe(undefined);
  });

  it("Bastah Ship: two cards never refuse each other, the same card twice does", async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key = 'dukkan_ship'`);
    const d = SETTING_DEFAULTS.dukkan_ship;
    expect((await put({ key: "dukkan_ship", part: { price: 2.5 }, was: { price: d.price } })).status).toBe(200);
    expect((await put({ key: "dukkan_ship", part: { policy: { en: "Line", ar: "سطر" } }, was: { policy: d.policy } })).status).toBe(200);
    expect(await put({ key: "dukkan_ship", part: { price: 3 }, was: { price: d.price } })).toMatchObject({ status: 409, body: { result: "changed", value: { price: 2.5 } } });
    /* a city renamed on the Cities card while a Speeds draft was open: the draft is still saved, with the new name */
    const [first, ...rest] = d.cities;
    const cities = [{ en: "New name", ar: first.ar }, ...rest];
    const on = { ...d.levels, express: { ...d.levels.express, on: true, cities: [first.en] } };
    expect((await put({ key: "dukkan_ship", part: { levels: on }, was: { levels: d.levels } })).status).toBe(200);
    expect((await put({ key: "dukkan_ship", part: { cities }, was: { cities: d.cities }, renamed: [{ from: first.en, to: "New name" }] })).status).toBe(200);
    const next = { ...on, express: { ...on.express, price: 4 } };
    expect((await put({ key: "dukkan_ship", part: { levels: next }, was: { levels: on } })).status).toBe(200);
    expect((await saved("dukkan_ship")).levels.express).toMatchObject({ price: 4, cities: ["New name"] });
    await pool.query(`DELETE FROM platform_settings WHERE key = 'dukkan_ship'`);
  });

  it("the ready answers and the unsubscribe page", async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('canned_replies', 'dukkan_unsub_page')`);
    const canned = await import("@/app/api/diwan/tickets/canned/route");
    const save = async (body: object) => read(await canned.PUT(req("/api/diwan/tickets/canned", "PUT", body), { params: Promise.resolve({}) } as never));
    const one = [{ title: "A", body_en: "Hi", body_ar: "" }];
    expect((await save({ replies: one, was: [] })).status).toBe(200);
    expect((await save({ replies: one, was: [] })).status).toBe(200);
    expect(await save({ replies: [], was: [] })).toEqual({ status: 409, body: { result: "changed", replies: one } });
    expect((await save({ replies: [], was: one })).status).toBe(200);

    const unsub = await import("@/app/api/diwan/merchant-campaigns/unsub-page/route");
    const text = async (body: object) => read(await unsub.PUT(req("/api/diwan/merchant-campaigns/unsub-page", "PUT", body), { params: Promise.resolve({}) } as never));
    const start = (await read(await unsub.GET(req("/api/diwan/merchant-campaigns/unsub-page"), { params: Promise.resolve({}) } as never))).body.text;
    const mine = { en: "Bye", ar: start.ar };
    expect(await text({ ...mine, was: start })).toEqual({ status: 200, body: { result: "ok", text: mine } });
    expect((await text({ ...mine, was: start })).status).toBe(200);
    expect(await text({ en: "Other", ar: start.ar, was: start })).toEqual({ status: 409, body: { result: "changed", text: mine } });
    expect((await text({ en: "", ar: "", was: mine })).body.text).toEqual(start);
  });

  /* the starter template and a theme made in Diwan: a version instead of the whole design */
  it("the starter template: a save over a newer one keeps the newer one and sends it back", async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key = 'starter_template'`);
    const r = await import("@/app/api/diwan/settings/template/route");
    const { defaultConfig } = await import("@/components/storefront/config");
    const go = async (method: "GET" | "PUT" | "DELETE", body?: object) => read(await r[method](req("/api/diwan/settings/template", method, body), { params: Promise.resolve({}) } as never));
    const design = (types: number) => ({ ...defaultConfig, sections: defaultConfig.sections.slice(0, types) });
    const len = async () => (await pool.query(`SELECT jsonb_array_length(value->'sections') AS n FROM platform_settings WHERE key = 'starter_template'`)).rows[0]?.n ?? null;
    expect((await go("GET")).body).toEqual({ result: "ok", design: null, version: "" });
    /* two first saves at the same moment: one is kept */
    const two = await Promise.all([go("PUT", { config: design(1), was: "" }), go("PUT", { config: design(2), was: "" })]);
    expect(two.map((x) => x.status).sort()).toEqual([200, 409]);
    const v1 = (await go("GET")).body.version;
    const won = two.find((x) => x.status === 200);
    const lost = two.find((x) => x.status === 409);
    expect(won?.body.version).toBe(v1);
    expect(lost?.body).toMatchObject({ result: "changed", version: v1 });
    expect(lost?.body.design.sections).toHaveLength(await len());
    /* the next save, then the same one again after a lost answer */
    const next = await go("PUT", { config: design(3), was: v1 });
    expect(next.status).toBe(200);
    expect(await go("PUT", { config: design(3), was: v1 })).toEqual(next);
    /* an old version, none at all, or not a text */
    for (const was of [v1, "", undefined, null, 5]) expect((await go("PUT", { config: design(1), was })).status).toBe(409);
    for (const was of [v1, "", undefined]) expect((await go("DELETE", { was })).body).toMatchObject({ result: "changed", version: next.body.version });
    expect(await len()).toBe(3);
    /* back to the original, also when asked twice; a save from before that is refused */
    expect((await go("DELETE", { was: next.body.version })).body).toMatchObject({ result: "ok" });
    expect((await go("DELETE", { was: next.body.version })).status).toBe(200);
    expect(await go("PUT", { config: design(1), was: next.body.version })).toEqual({ status: 409, body: { result: "changed", design: null, version: "" } });
    expect(await len()).toBe(null);
  });

  it("a theme's details: nothing cut, a live one keeps its words, and a step gives the version before it", async () => {
    const id = `t${++n}`;
    const T = { en: "Theme", ar: "ثيم" };
    await pool.query(`INSERT INTO catalog_themes (id, source, status, name, tagline, design) VALUES ($1, 'design', 'live', $2, $2, '{"sections":[]}')`, [id, JSON.stringify(T)]);
    const { PATCH } = await import("@/app/api/diwan/themes/[id]/route");
    const go = async (body: object, of = id) => read(await PATCH(req(`/api/diwan/themes/${of}`, "PATCH", body), { params: Promise.resolve({ id: of }) } as never));
    const tags = (k: number) => Array.from({ length: k }, (_, i) => ({ en: `tag ${i}`, ar: "" }));
    const saved = async () => (await pool.query(`SELECT name, tagline, tags, status FROM catalog_themes WHERE id = $1`, [id])).rows[0];
    const one = await go({ tags: tags(6) });
    expect(one.status).toBe(200);
    expect(await go({ tags: tags(8), name: { en: "New", ar: "New" } })).toEqual({ status: 400, body: { result: "invalid", field: "tags", why: "many", count: 8, max: 6 } });
    expect(await go({ name: { en: "a".repeat(41), ar: "" } })).toEqual({ status: 400, body: { result: "invalid", field: "name", why: "long", lang: "en", max: 40 } });
    /* live: never without its name or short line in both languages */
    for (const name of [{ en: "Theme", ar: "" }, { en: "", ar: "ثيم" }]) expect(await go({ name })).toEqual({ status: 409, body: { result: "not-ready", missing: "name" } });
    for (const tagline of [{ en: "", ar: "" }, { en: "Theme", ar: "" }]) expect(await go({ tagline })).toEqual({ status: 409, body: { result: "not-ready", missing: "tagline" } });
    expect(await saved()).toEqual({ name: T, tagline: T, tags: tags(6), status: "live" });
    const step = await go({ status: "hidden" });
    expect(step).toMatchObject({ status: 200, body: { was: one.body.updatedAt } });
    expect((await go({ tags: tags(2), updatedAt: step.body.updatedAt })).status).toBe(200);
    expect((await go({ tags: tags(1), updatedAt: one.body.updatedAt })).status).toBe(409);
    /* hidden: it may wait half written, but not go live so */
    expect((await go({ tagline: { en: "", ar: "" } })).status).toBe(200);
    expect(await go({ status: "live" })).toEqual({ status: 409, body: { result: "not-ready", missing: "tagline" } });
    /* a theme of the code, live: empty words are the code's own */
    const code = `c${++n}`;
    await pool.query(`INSERT INTO catalog_themes (id, source, status) VALUES ($1, 'code', 'live')`, [code]);
    expect((await go({ name: { en: "", ar: "" }, tagline: { en: "", ar: "" }, price: "5" }, code)).status).toBe(200);
    await pool.query(`DELETE FROM catalog_themes WHERE id = ANY($1)`, [[id, code]]);
  });

  it("the order of the theme store: saved whole, once, and never over another staff member's", async () => {
    const { PUT, GET } = await import("@/app/api/diwan/themes/route");
    const go = async (order: unknown, was: unknown) => read(await PUT(req("/api/diwan/themes", "PUT", { order, was })));
    const list = async () => (await read(await GET(req("/api/diwan/themes")))).body.themes as { id: string; sort: number; updatedAt: string }[];
    const start = await list();
    const was = start.map((r) => r.id);
    /* the last theme first */
    const next = [was[was.length - 1], ...was.slice(0, -1)];
    expect(await go(next, was)).toEqual({ status: 200, body: { result: "ok" } });
    const now = await list();
    expect(now.map((r) => r.id)).toEqual(next);
    expect(now.map((r) => r.sort)).toEqual(next.map((_, i) => (i + 1) * 10));
    /* sent again after a lost answer: ok, nothing touched, and one line in the log */
    const lines = async () => (await pool.query(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'theme.order'`)).rows[0].n;
    const logged = await lines();
    expect((await go(next, was)).status).toBe(200);
    expect(await list()).toEqual(now);
    expect(await lines()).toBe(logged);
    /* two themes traded places: only those two count as changed */
    const swapped = [next[1], next[0], ...next.slice(2)];
    expect((await go(swapped, next)).status).toBe(200);
    expect((await list()).filter((r) => r.updatedAt !== now.find((x) => x.id === r.id)!.updatedAt).map((r) => r.id).sort()).toEqual([next[0], next[1]].sort());
    /* from a window opened before that: refused, and the order stays */
    expect(await go(was, next)).toEqual({ status: 409, body: { result: "changed" } });
    /* two at the same moment: one is kept, the other told */
    const both = await Promise.all([go(next, swapped), go([...swapped].reverse(), swapped)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const last = (await list()).map((r) => r.id);
    /* a theme added meanwhile is never left without its place */
    const extra = `t${++n}`;
    await pool.query(`INSERT INTO catalog_themes (id, source, name, sort) VALUES ($1, 'design', '{"en":"T","ar":"T"}', 99999)`, [extra]);
    expect((await go(was, last)).status).toBe(409);
    await pool.query(`DELETE FROM catalog_themes WHERE id = $1`, [extra]);
    for (const [order, before] of [[last.slice(1), last], [[...last.slice(1), last[1]], last], [[...last.slice(1), "no-such"], last], ["x", last], [[], []]]) expect((await go(order, before)).status).toBe(400);
    expect((await go(was, last)).status).toBe(200);
  });

  it("a merchant's campaign draft open in two tabs: the second save is told, with the draft as it is", async () => {
    const id = await store("pro");
    const { saveDraft, startCampaign } = await import("./campaigns");
    const words = (subject: string) => ({ channel: "email", subject, heading: "", body: "News", buttonLabel: "", buttonUrl: "", audience: { who: "all", days: 0, minOrders: 1 } });
    const made = await saveDraft(id, null, words("First"));
    if (made.status !== 200) throw new Error("not made");
    const d = made.body.campaign.id;
    /* two tabs opened on "First", saving at once: one is kept, the other told */
    const both = await Promise.all(["A", "B"].map((x) => saveDraft(id, d, { ...words(x), was: words("First") })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const won = both[0].status === 200 ? "A" : "B";
    expect(both.find((r) => r.status === 409)).toMatchObject({ body: { result: "changed", campaign: { id: d, subject: won } } });
    /* the winner's save again (its answer lost) is ok; the other one, once he chose his over it, too */
    expect((await saveDraft(id, d, { ...words(won), was: words("First") })).status).toBe(200);
    expect((await saveDraft(id, d, { ...words("Mine"), was: words(won) })).status).toBe(200);
    /* a filter alone counts; a tab from before `was` is not refused; another store's draft is not found */
    expect(await saveDraft(id, d, { ...words("X"), was: { ...words("Mine"), audience: { who: "buyers", days: 0, minOrders: 1 } } })).toMatchObject({ status: 409, body: { result: "changed" } });
    expect((await saveDraft(id, d, words("Old tab"))).status).toBe(200);
    expect((await saveDraft(await store("pro"), d, { ...words("X"), was: words("Old tab") })).status).toBe(404);
    expect(await startCampaign(id, d, words("Mine"))).toMatchObject({ status: 409, body: { result: "changed", campaign: { subject: "Old tab" } } });
    await pool.query(`UPDATE store_campaigns SET status = 'sent' WHERE id = $1`, [d]);
    expect(await saveDraft(id, d, { ...words("X"), was: words("First") })).toEqual({ status: 409, body: { result: "not-draft" } });
  });

  it("the design of a theme made in Diwan", async () => {
    const id = `t${++n}`;
    await pool.query(`INSERT INTO catalog_themes (id, source, name) VALUES ($1, 'design', '{"en":"T","ar":"T"}')`, [id]);
    const r = await import("@/app/api/diwan/themes/[id]/design/route");
    const { defaultConfig } = await import("@/components/storefront/config");
    const go = async (method: "GET" | "PUT", body?: object, of = id) => read(await r[method](req(`/api/diwan/themes/${of}/design`, method, body), { params: Promise.resolve({ id: of }) } as never));
    const design = (types: number) => ({ ...defaultConfig, sections: defaultConfig.sections.slice(0, types) });
    expect((await go("GET")).body).toMatchObject({ design: null, version: "" });
    const one = await go("PUT", { config: design(1), was: "" });
    expect(one.status).toBe(200);
    expect(await go("PUT", { config: design(1), was: "" })).toEqual(one);
    const late = await go("PUT", { config: design(2), was: "" });
    expect(late).toMatchObject({ status: 409, body: { result: "changed", version: one.body.version } });
    expect(late.body.design.sections).toHaveLength(1);
    expect((await go("PUT", { config: design(2), was: one.body.version })).status).toBe(200);
    expect((await go("PUT", { config: design(2), was: "" }, "no-such-theme")).status).toBe(404);
    await pool.query(`DELETE FROM catalog_themes WHERE id = $1`, [id]);
  });
});
