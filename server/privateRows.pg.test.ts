/* A theme developer's details and the address a staff member signs in from are locked in the database, on a real
   Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test, made for it. */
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
const IP = "203.0.113.77";
type Route = (r: NextRequest, c?: unknown) => Promise<Response>;

describe.skipIf(!ok)("private rows of Diwan", () => {
  let pool: import("pg").Pool;
  let raw: import("pg").Client;
  let cookie = "";
  let staffId = "";
  let n = Date.now() % 1_000_000_000;
  const req = (path: string, method: string, body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", "x-forwarded-for": IP, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const call = async (route: Route, method: string, body: unknown, id?: string) => {
    const r = await route(req("/x", method, body), { params: Promise.resolve(id ? { id } : {}) });
    return { status: r.status, body: await r.json() };
  };
  /* as it is stored: this client opens nothing */
  const stored = async (id: string) => (await raw.query(`SELECT name, email, company FROM developers WHERE id = $1`, [id])).rows[0] as Record<string, string>;

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const { Client } = await import("pg");
    raw = new Client({ connectionString: url });
    await raw.connect();
    const { emailKey, seal } = await import("./crypto");
    const mail = `p${++n}@example.test`;
    staffId = String((await pool.query(`INSERT INTO staff (email, email_hash, name, role, password_hash) VALUES ($1, $2, 'S', 'owner', 'none') RETURNING id`, [seal(mail), emailKey(mail)])).rows[0].id);
    const res = NextResponse.json({});
    expect(await (await import("./staff")).startStaffSession(res, req("/", "GET"), staffId, "none", true)).toBe(true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 120_000);
  afterAll(async () => {
    await raw?.end();
    await pool?.end();
  });

  it("the address a staff member signs in from is locked", async () => {
    const { ip } = (await raw.query(`SELECT ip FROM staff_sessions WHERE staff_id = $1`, [staffId])).rows[0];
    expect(ip).toMatch(/^e1:/);
    expect((await pool.query(`SELECT ip FROM staff_sessions WHERE staff_id = $1`, [staffId])).rows[0].ip).toBe(IP);
  });

  it("a developer's name, email and company are locked, read as typed, and his email is still one developer's", async () => {
    const add = (await import("@/app/api/diwan/marketplace/developers/route")).POST as Route;
    const change = (await import("@/app/api/diwan/marketplace/developers/[id]/route")).PATCH as Route;
    const list = (await import("@/app/api/diwan/marketplace/route")).GET as Route;
    const dev = { name: "Omar Saleh", email: `dev${++n}@example.test`, company: "Saleh Studio", status: "waiting", sharePct: 70 };
    const made = await call(add, "POST", dev);
    expect(made.body.result).toBe("ok");
    const locked = async () => {
      for (const v of Object.values(await stored(made.body.id))) expect(v).toMatch(/^e1:/);
    };
    await locked();
    expect((await call(add, "POST", dev)).body).toEqual({ result: "taken" });
    const other = await call(add, "POST", { ...dev, email: `x${dev.email}` });
    expect((await call(change, "PATCH", { ...dev, company: "New Studio", was: dev }, made.body.id)).body).toEqual({ result: "ok" });
    await locked();
    expect((await call(change, "PATCH", dev, other.body.id)).body).toEqual({ result: "taken" });
    /* the changed email is what counts from now on */
    expect((await call(change, "PATCH", { ...dev, email: `new${dev.email}` }, made.body.id)).body).toEqual({ result: "ok" });
    expect((await call(change, "PATCH", dev, other.body.id)).body).toEqual({ result: "ok" });
    const seen = (await call(list, "GET", undefined)).body.developers.find((d: { id: string }) => d.id === made.body.id);
    expect(seen).toMatchObject({ name: dev.name, email: `new${dev.email}`, company: dev.company });
  });

  it("developers saved open before are locked at the start, and their emails stay taken", async () => {
    const mail = `old${++n}@example.test`;
    const id = String((await raw.query(`INSERT INTO developers (name, email, company) VALUES ('Old Name', $1, 'Old Co') RETURNING id`, [mail])).rows[0].id);
    await (await import("./encryptData")).encryptOldRows(pool);
    for (const v of Object.values(await stored(id))) expect(v).toMatch(/^e1:/);
    const add = (await import("@/app/api/diwan/marketplace/developers/route")).POST as Route;
    expect((await call(add, "POST", { name: "Someone", email: mail, company: "", status: "waiting", sharePct: 70 })).body).toEqual({ result: "taken" });
  });
});
