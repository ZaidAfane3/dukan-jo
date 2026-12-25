/* A batch left 'sending' by a stopped campaign is settled by itself, once, on a real Postgres. It writes rows, so it runs only
   with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_leftovers_test npx vitest run server/campaignLeftovers.pg.test.ts */
import { beforeAll, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ n: 0 }));
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async () => undefined, sendEmailBatch: async () => (calls.n++, 200) }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("a stopped campaign's last batch", () => {
  let pool: import("pg").Pool;
  let account = "";
  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const k = Date.now() % 1_000_000_000;
    account = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`l${k}@example.test`, `+9627${k}`])).rows[0].id);
  }, 120_000);

  it.each([
    ["store_campaigns", "store_campaign_recipients"],
    ["merchant_campaigns", "merchant_campaign_recipients"],
  ])("%s: skipped and counted once, with no new start, by two kicks at once", async (table, rows) => {
    const store = table === "store_campaigns";
    const id = String((await pool.query(`INSERT INTO ${table} (${store ? "account_id, " : ""}status, recipients, started_at, finished_at) VALUES (${store ? "$1, " : ""}'stopped', 1, now(), now()) RETURNING id`, store ? [account] : [])).rows[0].id);
    /* handed over 3 seconds less than 3 minutes ago: too young to settle when the worker first looks */
    await pool.query(`INSERT INTO ${rows} (campaign_id, ${store ? "contact_hash" : "account_id"}, status, batch, claimed_at, key_at) VALUES ($1, $2, 'sending', 'b1', now() - interval '177 seconds', now() - interval '177 seconds')`, [id, account]);
    const kick = store ? (await import("./campaigns")).kickCampaigns : (await import("./merchantCampaigns")).kickMerchantCampaigns;
    kick();
    kick();
    const state = async () => (await pool.query(`SELECT r.status, c.skipped FROM ${rows} r JOIN ${table} c ON c.id = r.campaign_id WHERE c.id = $1`, [id])).rows[0];
    await new Promise((r) => setTimeout(r, 1_000));
    expect(await state()).toEqual({ status: "sending", skipped: 0 });
    await vi.waitFor(async () => expect(await state()).toEqual({ status: "skipped", skipped: 1 }), { timeout: 12_000, interval: 500 });
    expect(calls.n).toBe(0);
  }, 30_000);
});
