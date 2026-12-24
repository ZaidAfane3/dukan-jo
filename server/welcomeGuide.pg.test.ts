/* What an account keeps of the welcome guide (app/api/account/welcome-guide), on a real Postgres. It writes rows, so it
   runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends
   in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_guide_test npx vitest run server/welcomeGuide.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";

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

describe.skipIf(!ok)("the welcome guide of an account", () => {
  let pool: import("pg").Pool;
  let route: typeof import("@/app/api/account/welcome-guide/route");
  let n = Date.now() % 1_000_000_000;

  const req = (cookie: string, body?: unknown) =>
    new NextRequest(`http://${HOST}/api/account/welcome-guide`, {
      method: body === undefined ? "GET" : "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.4.${++n % 250}.1` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  async function merchant() {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`g${k}@example.test`, `+9625${k}`])).rows[0].id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req(""), id, { passwordHash: "none" });
    const cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    return {
      id,
      get: async () => (await route.GET(req(cookie))).json(),
      post: async (body: unknown) => (await route.POST(req(cookie, body))).status,
      kept: async () => (await pool.query(`SELECT guide_step AS step, guide_end AS end, guide_ended_at IS NOT NULL AS ended FROM accounts WHERE id = $1`, [id])).rows[0],
    };
  }

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    route = await import("@/app/api/account/welcome-guide/route");
  }, 60_000);

  it("a new account is asked; the furthest step stays, whatever comes late, and is only its own", async () => {
    const [a, b] = [await merchant(), await merchant()];
    expect(await a.get()).toMatchObject({ ask: true, step: null });
    for (const step of [3, 5, 4]) expect(await a.post({ step })).toBe(200);
    expect(await a.get()).toMatchObject({ ask: true, step: 5 });
    expect(await b.get()).toMatchObject({ ask: true, step: null });
  });

  it("the first end is the one kept, and nothing changes it", async () => {
    const m = await merchant();
    expect(await m.post({ step: 6, end: "skip" })).toBe(200);
    expect(await m.post({ step: 9, end: "done" })).toBe(200);
    expect(await m.post({ step: 7 })).toBe(200);
    expect(await m.kept()).toEqual({ step: 6, end: "skip", ended: true });
    expect(await m.get()).toMatchObject({ ask: false });
  });

  it.each([{}, { step: 0 }, { step: 10 }, { step: 2.5 }, { step: "4" }, { end: "skip" }, { step: 2, end: "later" }, { step: 2, end: null }])("%j is refused", async (body) => {
    const m = await merchant();
    expect(await m.post(body)).toBe(400);
    expect(await m.kept()).toEqual({ step: null, end: null, ended: false });
  });

  it("signed out: refused", async () => {
    expect((await route.GET(req(""))).status).toBe(401);
    expect((await route.POST(req("", { step: 2 }))).status).toBe(401);
  });

  it("an account from before the guide never gets it, and one made after does, however often the server starts", async () => {
    const { DIWAN_SCHEMA } = await import("./schema");
    const old = await merchant();
    await pool.query(`ALTER TABLE accounts DROP COLUMN guide_ended_at`);
    await pool.query(DIWAN_SCHEMA);
    const fresh = await merchant();
    await pool.query(DIWAN_SCHEMA);
    expect(await old.get()).toMatchObject({ ask: false });
    expect(await fresh.get()).toMatchObject({ ask: true });
  }, 60_000);
});
