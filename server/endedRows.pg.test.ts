/* The daily clean-up of ended sign-ins, codes and unfinished sign-ups (server/endedRows.ts) on a real Postgres. It
   deletes ended rows of the whole database, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment
   (never read from .env.local) of a database on this computer whose name ends in _test, made for it. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { deleteEndedRows } from "./endedRows";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

it("a table that can't be cleaned doesn't keep the others, and the failure is told", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const asked: string[] = [];
  const q = { query: async (sql: string) => (asked.push(sql), sql.includes("shopper_sessions") ? Promise.reject(new Error("no")) : { rows: [] }) };
  expect(await deleteEndedRows(q as never)).toBe(false);
  expect(asked).toHaveLength(8);
  expect(log).toHaveBeenCalledTimes(1);
  log.mockRestore();
});

describe.skipIf(!ok)("ended rows", () => {
  let pool: import("pg").Pool;
  const k = `ended-${Date.now()}`;
  beforeAll(async () => void (pool = (await (await import("./db")).db()) as import("pg").Pool), 120_000);
  afterAll(async () => void (await pool?.end()));

  it("go once they are of no use; what still works, or is still shown for a day, stays", async () => {
    const account = (await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $1, 'none') RETURNING id`, [k])).rows[0].id;
    const staff = (await pool.query(`INSERT INTO staff (name, email, role, password_hash) VALUES ('T', $1, 'owner', 'none') RETURNING id`, [k])).rows[0].id;
    const shopper = (await pool.query(`INSERT INTO shopper_accounts (phone_hash, phone) VALUES ($1, $1) RETURNING id`, [k])).rows[0].id;
    /* the row's name, and when it ends (from now) */
    const rows: [string, string][] = [["works", "1 hour"], ["ended", "-1 hour"], ["old", "-25 hours"]];
    for (const [name, end] of rows) {
      const p = [`${k}-${name}`, end];
      const at = `now() + $2::interval`;
      await pool.query(`INSERT INTO sessions (token_hash, expires_at, account_id) VALUES ($1, ${at}, $3)`, [...p, account]);
      await pool.query(`INSERT INTO shopper_sessions (token_hash, expires_at, shopper_id) VALUES ($1, ${at}, $3)`, [...p, shopper]);
      await pool.query(`INSERT INTO staff_sessions (token_hash, expires_at, staff_id) VALUES ($1, ${at}, $3)`, [...p, staff]);
      await pool.query(`INSERT INTO staff_signins (token_hash, expires_at, staff_id, password_hash) VALUES ($1, ${at}, $3, 'none')`, [...p, staff]);
      await pool.query(`INSERT INTO staff_devices (token_hash, expires_at, staff_id, password_hash, email_hash) VALUES ($1, ${at}, $3, 'none', '')`, [...p, staff]);
      await pool.query(`INSERT INTO signup_pending (token_hash, expires_at, email, email_hash, name, phone, phone_hash, password_hash) VALUES ($1, ${at}, 'a', 'a', 'a', 'a', 'a', 'a')`, p);
      await pool.query(`INSERT INTO email_codes (ref, expires_at, purpose, email_hash, code_hash) VALUES ($1, ${at}, 'signup', 'a', 'a')`, p);
      await pool.query(`INSERT INTO password_resets (contact_hash, expires_at, code_hash, channel) VALUES ($1, ${at}, 'a', 'email')`, p);
    }
    await pool.query(`INSERT INTO sessions (token_hash, expires_at, account_id, replaced_at) VALUES ($1, now() + interval '9 days', $3, now() - interval '23 hours'), ($2, now() + interval '9 days', $3, now() - interval '25 hours')`, [`${k}-replaced`, `${k}-replaced-old`, account]);
    await pool.query(`INSERT INTO password_resets (contact_hash, expires_at, code_hash, channel, token_expires_at) VALUES ($1, now() - interval '25 hours', 'a', 'email', now())`, [`${k}-token`]);

    expect(await deleteEndedRows(pool)).toBe(true);
    const left = async (table: string, col = "token_hash") =>
      (await pool.query(`SELECT ${col} AS v FROM ${table} WHERE ${col} LIKE $1 ORDER BY 1`, [`${k}-%`])).rows.map((r) => String(r.v).slice(k.length + 1));
    expect(await left("sessions")).toEqual(["replaced", "works"]);
    for (const t of ["shopper_sessions", "staff_sessions", "staff_signins", "staff_devices"]) expect(await left(t), t).toEqual(["works"]);
    expect(await left("signup_pending")).toEqual(["ended", "works"]);
    expect(await left("email_codes", "ref")).toEqual(["ended", "works"]);
    expect(await left("password_resets", "contact_hash")).toEqual(["ended", "token", "works"]);
  });
});
