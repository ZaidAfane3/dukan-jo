/* A server whose database must have data (DATABASE_MUST_HAVE_DATA=on, server/db.ts) stays closed on an empty one. It makes
   and drops a database of its own beside DATABASE_URL's, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment (never read from .env.local) of a database on this computer whose name ends in _test. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const given = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(given);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && /^\/[a-z0-9_]+_test$/.test(u.pathname);
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("a database that must have data", () => {
  const own = ok ? new URL(given).pathname.slice(1).replace(/_test$/, "_empty_test") : "";
  const at = (name: string) => Object.assign(new URL(given), { pathname: `/${name}` }).href;
  const g = globalThis as unknown as { dukkanPool?: import("pg").Pool; dukkanReady?: Promise<void> };
  async function outside(name: string, sql: string) {
    const c = new (await import("pg")).Client({ connectionString: at(name) });
    await c.connect();
    try {
      return (await c.query(sql)).rows;
    } finally {
      await c.end();
    }
  }
  const tables = async () => Number((await outside(own, `SELECT count(*) AS n FROM pg_tables WHERE schemaname = 'public'`))[0].n);
  /* as a server that just started */
  const health = async () => {
    g.dukkanReady = undefined;
    return (await (await import("@/app/api/health/route")).GET()).status;
  };

  beforeAll(async () => {
    await outside("postgres", `DROP DATABASE IF EXISTS ${own} WITH (FORCE)`);
    await outside("postgres", `CREATE DATABASE ${own}`);
    process.env.DATABASE_URL = at(own);
  }, 60_000);
  afterEach(() => void vi.unstubAllEnvs());
  afterAll(async () => {
    await g.dukkanPool?.end();
    process.env.DATABASE_URL = given;
    await outside("postgres", `DROP DATABASE IF EXISTS ${own} WITH (FORCE)`);
  }, 60_000);

  it("empty: closed, nothing made in it, and the log says so once; off, it is a new installation", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_MUST_HAVE_DATA", "on");
    expect(await health()).toBe(503);
    expect(await health()).toBe(503);
    expect(await tables()).toBe(0);
    expect(log.mock.calls.filter((c) => String(c[0]).includes("DATABASE_MUST_HAVE_DATA"))).toHaveLength(1);
    log.mockRestore();
    /* not set, or set empty as docker-compose.yml passes a missing one */
    vi.stubEnv("DATABASE_MUST_HAVE_DATA", "");
    expect(await health()).toBe(200);
    expect(await tables()).toBeGreaterThan(50);
  }, 120_000);

  it("tables without any account are empty too; with one it opens", async () => {
    vi.stubEnv("DATABASE_MUST_HAVE_DATA", "on");
    expect(await health()).toBe(503);
    await outside(own, `INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', 'a@example.test', '1', 'none')`);
    expect(await health()).toBe(200);
  }, 60_000);

  it("the database comes back empty while the app runs: closed, the log says so once, and open again with the data back", async () => {
    vi.stubEnv("DATABASE_MUST_HAVE_DATA", "on");
    const running = async () => (await (await import("@/app/api/health/route")).GET()).status;
    const account = `INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', 'a@example.test', '1', 'none')`;
    expect(await running()).toBe(200);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await outside("postgres", `DROP DATABASE ${own} WITH (FORCE)`);
    await outside("postgres", `CREATE DATABASE ${own}`);
    /* the connections the drop closed are out of the pool */
    await vi.waitFor(() => expect(g.dukkanPool?.totalCount).toBe(0), { timeout: 10_000 });
    for (let i = 0; i < 3; i++) expect(await running()).toBe(503);
    expect(await tables()).toBe(0);
    expect(log.mock.calls.filter((c) => String(c[0]).includes("DATABASE_MUST_HAVE_DATA"))).toHaveLength(1);
    /* a copy put back, older than the newest tables: they are made */
    await outside(own, `CREATE TABLE accounts (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()); ${account}`);
    expect(await running()).toBe(200);
    expect(await tables()).toBeGreaterThan(50);
    log.mockRestore();
  }, 120_000);
});
