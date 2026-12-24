/* One device at a time, on a real Postgres: a finished sign-in ends the account's other sessions, and the browser that
   had one is told why. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment
   (never read from .env.local) of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_device_test npx vitest run server/oneDevice.pg.test.ts */
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
const PASSWORD = "the right password";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
type Route = (r: NextRequest, c?: unknown) => Promise<Response>;

describe.skipIf(!ok)("one device at a time", () => {
  let pool: import("pg").Pool;
  let auth: typeof import("./auth");
  let hash = "";
  const route: Record<string, Route> = {};
  let n = Date.now() % 10_000_000;
  let net = 0;

  const req = (body?: unknown, cookie = "", method = body === undefined ? "GET" : "POST") =>
    new NextRequest(`http://${HOST}/x`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `2001:db8:${(++net).toString(16)}:9::1` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (res: Response) => (res as NextResponse).cookies.getAll().filter((c) => c.name === "bastah-session" && c.value).map((c) => `${c.name}=${c.value}`).join("; ");
  async function merchant(twoStep = false) {
    const { emailKey } = await import("./crypto");
    const email = `d${++n}@example.test`;
    const { rows } = await pool.query(
      `INSERT INTO accounts (name, email, email_hash, phone, phone_hash, password_hash, totp_on) VALUES ('T', $1, $2, $3, $4, $5, $6) RETURNING id`,
      [email, emailKey(email), `+9627${n}`, `d${n}`, hash, twoStep],
    );
    await pool.query(`INSERT INTO shops (account_id) VALUES ($1) ON CONFLICT DO NOTHING`, [rows[0].id]);
    return { id: String(rows[0].id), email };
  }
  const logIn = async (email: string, cookie = "") => {
    const res = await route.login(req({ id: email, password: PASSWORD }, cookie));
    expect(res.status).toBe(200);
    return cookieOf(res);
  };
  const said = async (cookie: string, r: Route = route.me) => {
    const res = await r(req(undefined, cookie));
    return [res.status, ((await res.json()) as { result: string }).result];
  };
  const IN = [200, "ok"];
  const ENDED = [401, "other-device"];
  const OUT = [401, "none"];
  const standing = async (id: string) => (await pool.query(`SELECT 1 FROM sessions WHERE account_id = $1 AND replaced_at IS NULL AND NOT pending_totp`, [id])).rowCount;
  /* a sign-in waiting for its code, and a recovery code to finish it with */
  async function waiting(id: string, code: string) {
    const res = NextResponse.json({});
    await auth.startSession(res, req({}), id, { minutes: 15, pendingTotp: true, passwordHash: hash });
    await pool.query(`UPDATE accounts SET totp_recovery = array_append(COALESCE(totp_recovery, '{}'), $2) WHERE id = $1`, [id, sha(code)]);
    return cookieOf(res);
  }

  beforeAll(async () => {
    process.env.DUKKAN_DATA_KEY ??= Buffer.alloc(32, 7).toString("base64");
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    auth = await import("./auth");
    hash = await auth.hashPassword(PASSWORD);
    route.login = (await import("@/app/api/auth/login/route")).POST as Route;
    route.totp = (await import("@/app/api/auth/totp/route")).POST as Route;
    route.me = (await import("@/app/api/auth/me/route")).GET as Route;
    route.logout = (await import("@/app/api/auth/logout/route")).POST as Route;
    route.password = (await import("@/app/api/account/password/route")).POST as Route;
    route.storeGet = (await import("@/app/api/store/route")).GET as Route;
    route.storePut = (await import("@/app/api/store/route")).PUT as Route;
    route.orders = (await import("@/app/api/orders/route")).GET as Route;
    route.documents = (await import("@/app/api/documents/route")).GET as Route;
    route.account = (await import("@/app/api/account/route")).GET as Route;
    route.instagram = (await import("@/app/api/instagram/route")).GET as Route;
    route.domain = (await import("@/app/api/shop/domain/route")).GET as Route;
  }, 60_000);
  afterAll(async () => void (await pool?.end()));

  it("a second device ends the first, on every route, and the first is told why", async () => {
    const m = await merchant();
    const first = await logIn(m.email);
    expect(await said(first)).toEqual(IN);
    const second = await logIn(m.email);
    expect(await said(second)).toEqual(IN);
    for (const r of ["me", "storeGet", "orders", "documents", "account", "instagram", "domain"]) expect([r, await said(first, route[r])]).toEqual([r, ENDED]);
    const save = await route.storePut(req({ set: { "seen-example": "{}" } }, first, "PUT"));
    expect([save.status, ((await save.json()) as { result: string }).result]).toEqual(ENDED);
    expect(await standing(m.id)).toBe(1);
    /* and back again on the first: the second is the one told */
    const again = await logIn(m.email, first);
    expect(await said(again)).toEqual(IN);
    expect(await said(second)).toEqual(ENDED);
  });

  it("another merchant's sign-in ends nobody else's", async () => {
    const [a, b] = [await merchant(), await merchant()];
    const his = await logIn(a.email);
    await logIn(b.email);
    expect(await said(his)).toEqual(IN);
  });

  it("no cookie, a made-up one, a session logged out: nothing is told", async () => {
    const m = await merchant();
    const c = await logIn(m.email);
    await route.logout(req({}, c));
    await logIn(m.email);
    for (const x of ["", "bastah-session=made-up", `bastah-session=${"x".repeat(500)}`, c]) expect(await said(x)).toEqual(OUT);
  });

  it("the reason is told for a day, and an ended session never works again", async () => {
    const m = await merchant();
    const first = await logIn(m.email);
    await logIn(m.email);
    await pool.query(`UPDATE sessions SET replaced_at = now() - interval '25 hours' WHERE account_id = $1 AND replaced_at IS NOT NULL`, [m.id]);
    expect(await said(first)).toEqual(OUT);
  });

  it("a sign-in waiting for its code disconnects nobody; the finished one does", async () => {
    const m = await merchant(true);
    const res = NextResponse.json({});
    await auth.startSession(res, req({}), m.id);
    const first = cookieOf(res);
    const wait = await waiting(m.id, "ABCD2345");
    expect(await said(first)).toEqual(IN);
    expect(await said(wait)).toEqual(OUT);
    expect((await route.totp(req({ code: "WRNG2345" }, wait))).status).toBe(401);
    expect(await said(first)).toEqual(IN);
    const done = await route.totp(req({ code: "ABCD2345" }, wait));
    expect(done.status).toBe(200);
    expect(await said(cookieOf(done))).toEqual(IN);
    expect(await said(first)).toEqual(ENDED);
  });

  it("someone who only had the password, waiting for the code, is not told of the owner's sign-in", async () => {
    const m = await merchant(true);
    const thief = await waiting(m.id, "ABCD2345");
    await auth.startSession(NextResponse.json({}), req({}), m.id);
    expect(await said(thief)).toEqual(OUT);
    expect((await route.totp(req({ code: "ABCD2345" }, thief))).status).toBe(401);
    expect(await standing(m.id)).toBe(1);
  });

  it("finished at the same moment: exactly one stays", async () => {
    for (let i = 0; i < 6; i++) {
      const m = await merchant();
      const all = await Promise.all(Array.from({ length: 4 }, () => logIn(m.email)));
      expect(await standing(m.id)).toBe(1);
      const now = await Promise.all(all.map((c) => said(c)));
      expect(now.filter((x) => x[0] === 200)).toHaveLength(1);
      expect(now.filter((x) => x[1] === "other-device")).toHaveLength(3);
      /* the same with 2-step codes */
      const t = await merchant(true);
      const w = [await waiting(t.id, "ABCD2345"), await waiting(t.id, "EFGH2345")];
      await Promise.all([route.totp(req({ code: "ABCD2345" }, w[0])), route.totp(req({ code: "EFGH2345" }, w[1]))]);
      expect(await standing(t.id)).toBe(1);
    }
  }, 60_000);

  it("a new password keeps this device; signing in after it ends it like any sign-in", async () => {
    const m = await merchant();
    const c = await logIn(m.email);
    expect((await route.password(req({ current: PASSWORD, next: "a brand new one 7" }, c))).status).toBe(200);
    expect(await said(c)).toEqual(IN);
    expect((await route.login(req({ id: m.email, password: "a brand new one 7" }))).status).toBe(200);
    expect(await said(c)).toEqual(ENDED);
  });

  it("a new account's first session stands alone, and a suspended store's reason comes first", async () => {
    const { signInMade } = await import("./signup");
    const m = await merchant();
    const old = await logIn(m.email);
    const res = NextResponse.json({});
    await signInMade(res, req({}), m.id);
    expect(await said(old)).toEqual(ENDED);
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [m.id]);
    expect(await said(cookieOf(res))).toEqual([403, "suspended"]);
  });
});
