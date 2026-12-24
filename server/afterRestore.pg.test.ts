/* scripts/after-restore.mjs, run as a person runs it, on a real Postgres. It makes and drops a database of its own beside
   DATABASE_URL's, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test. */
import { spawn } from "node:child_process";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const given = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(given);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && /^\/[a-z0-9_]+_test$/.test(u.pathname);
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("after a restore", () => {
  const own = ok ? new URL(given).pathname.slice(1).replace(/_test$/, "_restore_test") : "";
  const at = (name: string) => Object.assign(new URL(given), { pathname: `/${name}` }).href;
  async function sql(q: string, name = own) {
    const c = new (await import("pg")).Client({ connectionString: at(name) });
    await c.connect();
    try {
      return (await c.query(q)).rows as Record<string, unknown>[];
    } finally {
      await c.end();
    }
  }
  /* `said`: called with everything it said so far, each time it says more */
  const script = (args: string[], said?: (out: string) => void) =>
    new Promise<{ code: number | null; out: string; err: string }>((done, failed) => {
      const p = spawn(process.execPath, [path.resolve(__dirname, "../scripts/after-restore.mjs"), ...args], { env: { ...process.env, DATABASE_URL: at(own) } });
      let out = "";
      let err = "";
      p.stdout.setEncoding("utf8").on("data", (d: string) => ((out += d), said?.(out)));
      p.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
      p.on("error", failed);
      p.on("close", (code) => done({ code, out, err }));
    });
  const SIGNINS = ["sessions", "shopper_sessions", "staff_sessions", "staff_devices", "staff_signins", "email_codes", "password_resets", "signup_pending"];
  /* everything the script may change, as text */
  const state = async () => {
    const all: Record<string, unknown> = {};
    for (const t of ["store_campaigns", "store_campaign_recipients", "merchant_campaigns", "merchant_campaign_recipients", "store_cart_auto", "store_next_codes", ...SIGNINS]) all[t] = await sql(`SELECT * FROM ${t} ORDER BY 1, 2`);
    return JSON.stringify(all);
  };

  beforeAll(async () => {
    await sql(`DROP DATABASE IF EXISTS ${own} WITH (FORCE)`, "postgres");
    await sql(`CREATE DATABASE ${own}`, "postgres");
    process.env.DATABASE_URL = at(own);
    const pool = await (await import("./db")).db();
    /* the start's background work (server/db.ts) is over once its connections are back */
    await new Promise((r) => setTimeout(r, 1_500));
    await pool.end();
    process.env.DATABASE_URL = given;
    await sql(`
      INSERT INTO accounts (id, name, email, phone, password_hash) VALUES (1, 'A', 'a', '1', 'none'), (2, 'B', 'b', '2', 'none');
      INSERT INTO shops (account_id, slug, status, suspended_at) VALUES (1, 'open-shop', 'active', NULL), (2, 'closed-shop', 'suspended', now());
      INSERT INTO staff (id, name, email, role, password_hash, active) VALUES (1, 'Lina On', 'l', 'owner', 'none', true), (2, 'Omar Off', 'o', 'owner', 'none', false);
      INSERT INTO shopper_accounts (id, phone_hash, phone) VALUES (1, 'h', 'p');
      INSERT INTO media_blocked (sha256, media_id) VALUES ('s', 'blocked-picture');
      INSERT INTO store_campaigns (id, account_id, status, recipients, sent, skipped, started_at) VALUES (1, 1, 'sending', 4, 1, 0, now()), (2, 1, 'sent', 1, 1, 0, now()), (3, 1, 'draft', 0, 0, 0, NULL);
      INSERT INTO store_campaign_recipients (campaign_id, contact_hash, contact, status) VALUES (1, 'a', NULL, 'sent'), (1, 'b', 'x', 'sending'), (1, 'c', 'x', 'waiting'), (1, 'd', 'x', 'waiting'), (2, 'a', NULL, 'sent');
      INSERT INTO merchant_campaigns (id, status, recipients, started_at) VALUES (1, 'sending', 2, now()), (2, 'draft', 0, NULL);
      INSERT INTO merchant_campaign_recipients (campaign_id, account_id, email, status) VALUES (1, 1, 'x', 'sending'), (1, 2, NULL, 'waiting');
      INSERT INTO store_cart_auto (account_id, enabled, first_hours, on_since) VALUES (1, true, 1, now() - interval '9 days'), (2, false, 1, now() - interval '9 days');
      INSERT INTO store_next_codes (account_id, code, coupon_id, order_number, starts, ends, used_order, email_state) VALUES
        (1, 'WAITS', 'c', 1, now(), now(), NULL, NULL), (1, 'GOING', 'c', 2, now(), now(), NULL, 'sending'), (1, 'USED', 'c', 3, now(), now(), 9, NULL);
      INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ('t', 1, now() + interval '9 days');
      INSERT INTO shopper_sessions (token_hash, shopper_id, expires_at) VALUES ('t', 1, now() + interval '9 days');
      INSERT INTO staff_sessions (token_hash, staff_id, expires_at) VALUES ('t', 1, now() + interval '9 days');
      INSERT INTO staff_devices (token_hash, staff_id, password_hash, email_hash, expires_at) VALUES ('t', 1, 'none', '', now() + interval '9 days');
      INSERT INTO staff_signins (token_hash, staff_id, password_hash, expires_at) VALUES ('t', 1, 'none', now() + interval '1 hour');
      INSERT INTO email_codes (ref, purpose, email_hash, code_hash, expires_at) VALUES ('s:1', 'signup', 'a', 'a', now() + interval '1 hour');
      INSERT INTO password_resets (contact_hash, code_hash, channel, expires_at) VALUES ('a', 'a', 'email', now() + interval '1 hour');
      INSERT INTO signup_pending (token_hash, email, email_hash, name, phone, phone_hash, password_hash, expires_at) VALUES ('t', 'a', 'a', 'a', 'a', 'a', 'a', now() + interval '1 hour');
    `);
  }, 120_000);
  afterAll(async () => void (await sql(`DROP DATABASE IF EXISTS ${own} WITH (FORCE)`, "postgres")), 60_000);

  it("on its own it only says what it would do, and what to check by hand", async () => {
    const before = await state();
    const r = await script([]);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain("Nothing was written");
    expect(r.out).toContain(`Database "${own}": 2 accounts`);
    expect(r.out).toMatch(/ 1 {2}stores' campaigns ended/);
    for (const listed of ["Lina On", "closed-shop", "blocked-picture"]) expect(r.out).toContain(listed);
    for (const not of ["Omar Off", "open-shop"]) expect(r.out).not.toContain(not);
    expect(await state()).toBe(before);
  }, 60_000);

  it("refuses a wrong option, and to write while the app is connected", async () => {
    const before = await state();
    expect((await script(["--wrtie"])).code).toBe(2);
    const app = new (await import("pg")).Client({ connectionString: at(own) });
    await app.connect();
    const r = await script(["--write"]);
    await app.end();
    expect(r.code).toBe(1);
    expect(r.err).toContain("stop the app first");
    expect(await state()).toBe(before);
  }, 60_000);

  it("refuses while the app runs on a quiet site: its pool closed its idle connections, and its next sweep opens one", async () => {
    const before = await state();
    const app = new (await import("pg")).Pool({ connectionString: at(own), idleTimeoutMillis: 5_000 });
    let sweep: ReturnType<typeof setTimeout> | undefined;
    try {
      await app.query("SELECT 1");
      await vi.waitFor(() => expect(app.totalCount).toBe(0), { timeout: 20_000 });
      sweep = setTimeout(() => void app.query("SELECT 1").catch(() => {}), 12_000);
      const r = await script(["--write"]);
      expect(r.code, r.out).toBe(1);
      expect(r.err).toContain("stop the app first");
      expect(await state()).toBe(before);
    } finally {
      clearTimeout(sweep);
      await app.end();
    }
  }, 120_000);

  it("writes nothing when the app comes while the changes are made", async () => {
    const before = await state();
    await sql(`CREATE FUNCTION slowly() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(4); RETURN NULL; END $$;
      CREATE TRIGGER slowly BEFORE DELETE ON signup_pending FOR EACH STATEMENT EXECUTE FUNCTION slowly()`);
    const app = new (await import("pg")).Client({ connectionString: at(own) });
    let came: Promise<unknown> | undefined;
    const r = await script(["--write"], (out) => {
      if (out.includes("password reset codes dropped")) came ??= app.connect();
    });
    await came;
    await app.end();
    await sql(`DROP TRIGGER slowly ON signup_pending; DROP FUNCTION slowly()`);
    expect(r.code, r.out).toBe(1);
    expect(r.err).toContain("nothing was written: 1 other connections are open");
    expect(await state()).toBe(before);
  }, 150_000);

  it("--write: nothing is left to send twice and everyone is signed out", async () => {
    /* the database's own "is it up" check comes and goes meanwhile (docker-compose.yml): it is not the app */
    const up = setInterval(() => void sql("SELECT 1").catch(() => {}), 5_000);
    const r = await script(["--write"]).finally(() => clearInterval(up));
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain("Written.");
    expect(await sql(`SELECT id::int, status, note, sent, skipped, finished_at IS NOT NULL AS ended FROM store_campaigns ORDER BY id`)).toEqual([
      { id: 1, status: "stopped", note: "restored", sent: 1, skipped: 3, ended: true },
      { id: 2, status: "sent", note: null, sent: 1, skipped: 0, ended: false },
      { id: 3, status: "draft", note: null, sent: 0, skipped: 0, ended: false },
    ]);
    expect(await sql(`SELECT id::int, status, skipped FROM merchant_campaigns ORDER BY id`)).toEqual([{ id: 1, status: "stopped", skipped: 2 }, { id: 2, status: "draft", skipped: 0 }]);
    for (const [t, address] of [["store_campaign_recipients", "contact"], ["merchant_campaign_recipients", "email"]])
      expect(await sql(`SELECT 1 FROM ${t} WHERE status IN ('waiting', 'sending') OR ${address} IS NOT NULL`)).toEqual([]);
    expect(await sql(`SELECT account_id::int AS id, on_since > now() - interval '1 hour' AS again FROM store_cart_auto ORDER BY 1`)).toEqual([{ id: 1, again: true }, { id: 2, again: false }]);
    expect(await sql(`SELECT code, email_state FROM store_next_codes ORDER BY order_number`)).toEqual([{ code: "WAITS", email_state: "done" }, { code: "GOING", email_state: "done" }, { code: "USED", email_state: null }]);
    for (const t of SIGNINS) expect(await sql(`SELECT 1 FROM ${t}`), t).toEqual([]);
    /* people and stores are as they were */
    expect(await sql(`SELECT (SELECT count(*)::int FROM accounts) AS a, (SELECT count(*)::int FROM shopper_accounts) AS s, (SELECT count(*)::int FROM staff) AS t`)).toEqual([{ a: 2, s: 1, t: 2 }]);
  }, 150_000);
});
