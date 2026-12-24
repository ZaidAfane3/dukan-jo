/* Run by hand once an older copy of the database was put back, BEFORE the app is started on it (docs/restore.md):
     node scripts/after-restore.mjs            only says what it would change (the default: nothing is written)
     node scripts/after-restore.mjs --write    changes it
   It reads the database's address from DATABASE_URL.

   A copy remembers the moment it was made, so an app started on it goes on from there: it would send emails people
   already got, and take sign-ins that were ended since. This script:
   - ends the campaigns still sending, the stores' and Bastah's own: whoever was not reached in the copy is counted
     skipped (server/campaigns.ts, server/merchantCampaigns.ts);
   - starts the automatic cart reminders' clock again: only baskets changed from now on get one (server/storeCarts.ts);
   - closes the emails of next-order codes still waiting; the codes themselves keep working (server/nextCodeEmails.ts);
   - signs everyone out (merchants, shoppers, Diwan's staff and their remembered browsers) and drops the open codes and
     unfinished sign-ups.
   Then it lists what a person has to check, as nothing in the copy can tell what was done after it: who can sign in to
   Diwan, the suspended stores and the pictures last taken down.
   Not covered: the notices about a plan or the free start (server/planRenewals.ts, server/freeStart.ts). The copy
   doesn't know the ones sent after it was made, so a store may get its last one once more.
   All changes are saved together or not at all. Running it again is harmless only until the app is started: after that
   it would sign everyone out again and end what is really being sent. So before it writes it watches the database for
   WATCH_S seconds, and refuses when anything else is connected to it. */
import pg from "pg";

/* a campaign still sending ends, and its readers not reached yet are counted on it, in one statement. `address`: the
   column with the reader's address, emptied as when the app ends one */
const endCampaigns = (campaigns, recipients, address) => `
  WITH gone AS (
    UPDATE ${recipients} r SET status = 'skipped', ${address} = NULL FROM ${campaigns} c
     WHERE c.id = r.campaign_id AND c.status = 'sending' AND r.status IN ('waiting', 'sending') RETURNING r.campaign_id
  ), per AS (SELECT campaign_id, count(*)::int AS n FROM gone GROUP BY campaign_id)
  UPDATE ${campaigns} c SET status = 'stopped', note = 'restored', finished_at = now(), updated_at = now(),
         skipped = c.skipped + COALESCE((SELECT n FROM per WHERE per.campaign_id = c.id), 0)
   WHERE c.status = 'sending'`;

const STEPS = [
  { table: "store_campaigns", what: "stores' campaigns ended", sql: endCampaigns("store_campaigns", "store_campaign_recipients", "contact") },
  { table: "merchant_campaigns", what: "Bastah's campaigns to merchants ended", sql: endCampaigns("merchant_campaigns", "merchant_campaign_recipients", "email") },
  { table: "store_cart_auto", what: "stores whose cart reminders start again from now", sql: `UPDATE store_cart_auto SET on_since = now() WHERE enabled` },
  { table: "store_next_codes", what: "waiting next-order code emails closed", sql: `UPDATE store_next_codes SET email_state = 'done' WHERE used_order IS NULL AND (email_state IS NULL OR email_state = 'sending')` },
  { table: "sessions", what: "merchants' sign-ins ended", sql: `DELETE FROM sessions` },
  { table: "shopper_sessions", what: "shoppers' sign-ins ended", sql: `DELETE FROM shopper_sessions` },
  { table: "staff_sessions", what: "staff sign-ins ended", sql: `DELETE FROM staff_sessions` },
  { table: "staff_devices", what: "staff browsers forgotten", sql: `DELETE FROM staff_devices` },
  { table: "staff_signins", what: "staff sign-ins waiting for a code dropped", sql: `DELETE FROM staff_signins` },
  { table: "email_codes", what: "emailed codes dropped", sql: `DELETE FROM email_codes` },
  { table: "password_resets", what: "password reset codes dropped", sql: `DELETE FROM password_resets` },
  { table: "signup_pending", what: "unfinished sign-ups dropped", sql: `DELETE FROM signup_pending` },
];

const CHECKS = [
  { table: "staff", title: "Can sign in to Diwan (switch off whoever should not)", sql: `SELECT name AS line FROM staff WHERE active ORDER BY id` },
  { table: "shops", title: "Suspended stores (suspend again any that is missing)", sql: `SELECT COALESCE(slug, '') || '  since ' || COALESCE(to_char(suspended_at, 'YYYY-MM-DD HH24:MI'), '?') AS line FROM shops WHERE status = 'suspended' ORDER BY suspended_at DESC NULLS LAST` },
  { table: "media_blocked", title: "Pictures last taken down (take down again any that is missing)", sql: `SELECT media_id || '  ' || to_char(created_at, 'YYYY-MM-DD HH24:MI') AS line FROM media_blocked ORDER BY created_at DESC LIMIT 20` },
];

const args = process.argv.slice(2);
const write = args.includes("--write");
if (args.some((a) => a !== "--write")) stop("the only option is --write");
if (!process.env.DATABASE_URL) stop("DATABASE_URL is not set");

function stop(why) {
  console.error(`after-restore: ${why}`);
  process.exit(2);
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
/* a table the copy doesn't have yet (it is older than the table) has nothing to change */
const there = async (table) => (await db.query(`SELECT to_regclass($1) IS NOT NULL AS yes`, [table])).rows[0].yes;

/* The app closes a connection it hasn't used for 30 s (server/db.ts) and its sweeps come once a minute, so on a quiet site
   there are moments without any: only a watch longer than a minute sees it. A connection stays open for those 30 s, so a
   look every LOOK_S seconds misses none. One that is not a second old is left for the next look: the database's own
   "is it up" check (docker-compose.yml) opens and closes one every few seconds. */
const WATCH_S = 70;
const LOOK_S = 2;
const sleep = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));
async function stopIfUsed() {
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()
     AND backend_type = 'client backend' AND backend_start < clock_timestamp() - interval '1 second'`);
  if (rows[0].n) throw new Error(`${rows[0].n} other connections are open to this database: stop the app first (docs/restore.md)`);
}

let saved = false;
try {
  await db.connect();
  if (!(await there("accounts"))) throw new Error("this database has no accounts table: the copy is not in it");
  const about = await db.query(`SELECT current_database() AS name, (SELECT count(*)::int FROM accounts) AS accounts, (SELECT max(created_at) FROM accounts) AS newest`);
  const { name, accounts, newest } = about.rows[0];
  console.log(`Database "${name}": ${accounts} accounts, the newest made ${newest ? newest.toISOString() : "never"}`);
  if (write) {
    console.log(`Watching for ${WATCH_S} seconds that nothing else uses this database...`);
    for (let s = 0; s < WATCH_S; s += LOOK_S) {
      await sleep(LOOK_S);
      await stopIfUsed();
    }
  }

  /* the dry run does the very same work and undoes it, so its numbers are the real ones */
  await db.query("BEGIN");
  for (const s of STEPS) {
    const n = (await there(s.table)) ? (await db.query(s.sql)).rowCount : 0;
    console.log(`  ${String(n).padStart(6)}  ${s.what}`);
  }
  /* and nothing came while the changes were made */
  if (write) {
    await sleep(1);
    await stopIfUsed();
  }
  await db.query(write ? "COMMIT" : "ROLLBACK");
  saved = write;
  console.log(write ? "Written." : "Nothing was written: this was a dry run. To write it: node scripts/after-restore.mjs --write");

  console.log("\nCheck these by hand: whatever was done after the copy was made is not in it.");
  for (const c of CHECKS) {
    const rows = (await there(c.table)) ? (await db.query(c.sql)).rows : [];
    console.log(`\n${c.title}:`);
    for (const r of rows) console.log(`  ${r.line}`);
    if (!rows.length) console.log("  none");
  }
} catch (e) {
  /* a change not committed is undone by the database when the connection closes */
  console.error(`after-restore: stopped, ${saved ? "after the changes above were written" : "nothing was written"}: ${e?.message ?? e}`);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
