/* The record of a deleted order on a real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment (never read from .env.local) of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_deletions_test npx vitest run server/orderDeletions.pg.test.ts */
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

describe.skipIf(!ok)("the record of a deleted order", () => {
  let pool: import("pg").Pool;
  let route: typeof import("@/app/api/order-deletions/route");
  let n = Date.now() % 1_000_000_000;
  const req = (method: string, cookie = "", body?: unknown, query = "") =>
    new NextRequest(`http://${HOST}/api/order-deletions${query}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": "10.9.0.1" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const call = async (r: Response | Promise<Response>) => (await r).json();
  async function merchant(): Promise<string> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`d${k}@example.test`, `+9627${k}`]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("GET"), String(rows[0].id));
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }
  const list = async (cookie: string) => (await call(route.GET(req("GET", cookie)))).deletions as { orderId: number; reason: string; deletedAt: string }[];

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    route = await import("@/app/api/order-deletions/route");
  }, 60_000);
  afterAll(async () => void (await pool?.end()));

  it("goes when the order is put back, at any age, and only the account's own", async () => {
    const [a, b] = [await merchant(), await merchant()];
    for (const c of [a, b]) expect(await call(route.POST(req("POST", c, { orderId: 1001, reason: "duplicate order" })))).toEqual({ result: "ok" });
    await pool.query(`UPDATE order_deletions SET deleted_at = now() - interval '40 days'`);
    expect(await call(route.DELETE(req("DELETE", a, undefined, "?orderId=1001")))).toEqual({ result: "ok", removed: 1 });
    expect(await list(a)).toEqual([]);
    expect(await list(b)).toHaveLength(1);
    expect((await call(route.DELETE(req("DELETE", "", undefined, "?orderId=1001")))).result).toBe("none");
  });
  it("deleted again: one record, with the newest reason and time", async () => {
    const a = await merchant();
    await call(route.POST(req("POST", a, { orderId: 1001, reason: "duplicate order" })));
    await pool.query(`UPDATE order_deletions SET deleted_at = now() - interval '2 days'`);
    await call(route.POST(req("POST", a, { orderId: 1001, reason: "customer refused it" })));
    const got = await list(a);
    expect(got).toHaveLength(1);
    expect(got[0].reason).toBe("customer refused it");
    expect(Date.now() - new Date(got[0].deletedAt).getTime()).toBeLessThan(60_000);
  });
});
