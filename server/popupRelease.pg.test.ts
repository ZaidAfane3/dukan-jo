/* A pop-up's draft released later than it was written, on a real Postgres: it starts when it is released, so "new
   stores" are the ones made from then on. Runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment, of a
   database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_popups_test npx vitest run server/popupRelease.pg.test.ts */
import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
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

describe.skipIf(!ok)("releasing a pop-up's draft", () => {
  let pool: import("pg").Pool;
  let staff = "";

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'S', 'owner', 'none') RETURNING id`, [`p${Date.now()}@example.test`]);
    const token = randomBytes(32).toString("base64url");
    await pool.query(`INSERT INTO staff_sessions (token_hash, staff_id, verified, expires_at) VALUES ($1, $2, true, now() + interval '1 hour')`, [createHash("sha256").update(token).digest("hex"), rows[0].id]);
    staff = `bastah-diwan=${token}`;
  }, 60_000);
  afterAll(async () => {
    await pool?.end();
  });

  const add = async (startsAt: string, status = "draft") =>
    String(
      (await pool.query(`INSERT INTO popups (title_en, title_ar, body_en, body_ar, audience, starts_at, status) VALUES ('T', 'ت', '', '', '{"newStores": true}', now() + $1::interval, $2) RETURNING id`, [startsAt, status])).rows[0].id,
    );
  const release = async (id: string, status = "live") => {
    const { PATCH } = await import("@/app/api/diwan/popups/[id]/route");
    const r = await PATCH(
      new NextRequest(`http://${HOST}/api/diwan/popups/${id}`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, cookie: staff, "content-type": "application/json" }, body: JSON.stringify({ status }) }),
      { params: Promise.resolve({ id }) } as never,
    );
    return r.status;
  };
  /* its start, in seconds from now */
  const start = async (id: string) => Number((await pool.query(`SELECT extract(epoch FROM starts_at - now()) AS s FROM popups WHERE id = $1`, [id])).rows[0].s);

  it("starts now when its start has passed", async () => {
    const id = await add("-3 days");
    expect(await release(id)).toBe(200);
    expect(Math.abs(await start(id))).toBeLessThan(30);
  });
  it("keeps a start still to come", async () => {
    const id = await add("2 days");
    expect(await release(id)).toBe(200);
    expect(await start(id)).toBeGreaterThan(47 * 3600);
  });
  it("an edit of a released one never moves its start back", async () => {
    const { PATCH } = await import("@/app/api/diwan/popups/[id]/route");
    const save = async (id: string, startsAt: number, endsAt: number | null = null) => {
      const iso = (s: number) => new Date(Date.now() + s * 1000).toISOString();
      const body = { template: "card", slots: { title: { en: "T", ar: "ت" }, body: { en: "B", ar: "ن" } }, placement: "home", audience: { newStores: true }, startsAt: iso(startsAt), endsAt: endsAt === null ? null : iso(endsAt), priority: 0 };
      const r = await PATCH(
        new NextRequest(`http://${HOST}/api/diwan/popups/${id}`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, cookie: staff, "content-type": "application/json" }, body: JSON.stringify(body) }),
        { params: Promise.resolve({ id }) } as never,
      );
      return { status: r.status, body: await r.json() };
    };
    const live = await add("-1 hour", "live");
    expect(await save(live, -9 * 3600)).toMatchObject({ status: 200 });
    expect(Math.abs((await start(live)) + 3600)).toBeLessThan(30);
    expect(await save(live, -9 * 3600, -2 * 3600)).toMatchObject({ status: 400, body: { field: "endsAt" } });
    const waiting = await add("2 days", "live");
    expect(await save(waiting, -9 * 3600)).toMatchObject({ status: 200 });
    expect(Math.abs(await start(waiting))).toBeLessThan(30);
    const draft = await add("-1 hour");
    expect(await save(draft, -9 * 3600)).toMatchObject({ status: 200 });
    expect(await start(draft)).toBeLessThan(-8 * 3600);
  });
  it("keeps the start of one already live when it is ended", async () => {
    const id = await add("-3 days", "live");
    expect(await release(id, "ended")).toBe(200);
    expect(await start(id)).toBeLessThan(-71 * 3600);
  });
});
