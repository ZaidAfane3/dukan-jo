import type { PlansSetting } from "@/components/plans";
import { db } from "./db";
import { emailNotice, queueNoticeEmail, sendQueuedNotices } from "./notify";
import { sweepRenewals } from "./planRenewals";
import { readSetting, type Reader } from "./settings";
import { REAL_STORE_ORDER } from "./orderSql";

/* The free start of a store nobody gave a plan (owner, 22 Dec 2026; the rules in components/plans.ts freeStart):

   1. its first `freeOrders` orders (Diwan, 5) are free and everything works;
   2. when the last of them comes, its time is saved on the shop (free_used_at, once: a later cancelled order moves
      nothing) and he is told. He has `chooseDays` days (Diwan, 3) to choose a plan, and the store keeps selling;
   3. with no plan by then, new customer orders pause: the store and its products stay visible, its bar, cart and
      checkout say only "Orders are paused for now", and the server refuses the order under the store's own order lock
      (server/storeOrders.ts placeStoreOrder). He is told again;
   4. a plan given by staff starts orders again at once: nothing is stored that has to be undone.

   A suspended store is told none of it: its page is closed, so "your store is still visible" would be untrue. What it was
   not told waits: once staff open it again, the next sweep tells it what is true then, once.

   Counted: the orders customers placed, as everywhere else (server/orderSql.ts REAL_STORE_ORDER): a cash order when it is
   placed, whatever happens to it later; a card or CliQ one once its payment was received. Orders the merchant adds
   himself are never counted and never stopped. A store that already had them all before this existed gets its days from
   the first time it is seen here (an order, his dashboard, or the sweep), so no store stops at once.

   A paid plan near and past its last paid day: server/planRenewals.ts, swept by the same loop. */

/** A store told that its free orders are used: what its email needs, once the change is committed */
export type FreeNotice = { accountId: string; noticeId: string; params: Record<string, number> };

const days = (s: PlansSetting) => Number(s.chooseDays);
/* its last free order is saved, for a number of free orders that still holds */
const usedSql = (s: PlansSetting, shop: string) => `(${shop}.free_used_at IS NOT NULL AND ${shop}.free_used_of >= ${Number(s.freeOrders)})`;

/** Whether a shops row's new customer orders are paused, as SQL (the same rule as components/plans.ts freeStart). Only
    numbers go into the text. */
export const freePausedSql = (s: PlansSetting, shop: string): string =>
  `(${shop}.plan IS NULL AND ${usedSql(s, shop)} AND ${shop}.free_used_at + make_interval(hours => ${days(s) * 24}) <= now())`;

/** Whether a shops row's free orders are all used and saved, with no plan yet (its days run, or orders are paused) */
export const freeUsedSql = (s: PlansSetting, shop: string): string => `(${shop}.plan IS NULL AND ${usedSql(s, shop)})`;

/** Saves when a store's last free order came and puts the notice in his bell, both or neither, only once however many
    ask at the same moment (one UPDATE; `q`: the order's own transaction). `accountId` null: every store. The stores told,
    for freeUsedNotice after the commit; one store with no `q`: its email goes from here (every store: the sweep queues
    them). */
export async function noteFreeUsed(accountId: string | null, q?: Reader): Promise<FreeNotice[]> {
  const on = q ?? (await db());
  const s = await readSetting("plans", on);
  const params = { orders: s.freeOrders, days: s.chooseDays };
  const { rows } = await on.query(
    `WITH told AS (
       UPDATE shops s SET free_used_at = now(), free_used_of = $1, free_paused_told = false
        WHERE ${accountId === null ? "" : "s.account_id = $3 AND "}s.plan IS NULL AND s.status <> 'suspended' AND NOT COALESCE(${usedSql(s, "s")}, false)
          AND (SELECT count(*) FROM (SELECT 1 FROM store_orders o WHERE o.account_id = s.account_id AND ${REAL_STORE_ORDER()} LIMIT $1) x) >= $1
        RETURNING s.account_id)
     INSERT INTO notifications (account_id, kind, params) SELECT account_id, 'freeUsed', $2::jsonb FROM told RETURNING id, account_id`,
    [s.freeOrders, JSON.stringify(params), ...(accountId === null ? [] : [accountId])],
  );
  const told = (rows ?? []).map((r: Record<string, unknown>) => ({ accountId: String(r.account_id), noticeId: String(r.id), params }));
  if (!q && accountId !== null) freeUsedNotice(told);
  return told;
}

/** Their emails; call it after the COMMIT. Never waits and never throws. */
export function freeUsedNotice(told: FreeNotice[]): void {
  for (const n of told) emailNotice(n.accountId, "freeUsed", n.params, n.noticeId);
}

/** One sweep: the stores whose free orders ran out unseen, then the ones whose days ended since, told once each. Gives
    how many were told orders paused. Their emails are queued: the caller then awaits notify.ts sendQueuedNotices. */
export async function sweepFreeStarts(): Promise<number> {
  const pool = await db();
  /* by the time an email goes: still no plan, not suspended, and his days still run (or his orders are still paused) */
  const running = "free_used_at IS NOT NULL AND NOT free_paused_told";
  const still = (accountId: string, mark: typeof running | "free_paused_told") => async () =>
    (await pool.query(`SELECT 1 FROM shops WHERE account_id = $1 AND plan IS NULL AND status <> 'suspended' AND ${mark}`, [accountId])).rows.length > 0;
  for (const n of await noteFreeUsed(null)) queueNoticeEmail({ ...n, kind: "freeUsed", still: still(n.accountId, running) });
  const s = await readSetting("plans", pool);
  const paused = freePausedSql(s, "s");
  /* no longer paused (a plan, or more days or orders from Diwan): he is told again if it ever pauses again */
  await pool.query(`UPDATE shops s SET free_paused_told = false WHERE s.free_paused_told AND NOT COALESCE(${paused}, false)`);
  const { rows } = await pool.query(
    `WITH told AS (UPDATE shops s SET free_paused_told = true WHERE NOT s.free_paused_told AND s.status <> 'suspended' AND ${paused} RETURNING s.account_id)
     INSERT INTO notifications (account_id, kind, params) SELECT account_id, 'freePaused', '{}'::jsonb FROM told RETURNING id, account_id`,
  );
  for (const r of rows) queueNoticeEmail({ accountId: String(r.account_id), kind: "freePaused", params: {}, noticeId: String(r.id), still: still(String(r.account_id), "free_paused_told") });
  return rows.length;
}

/* one loop per server process, kept across Next's reloads of this file in development (as server/storeCarts.ts) */
const SWEEP_MS = 60_000;
const ga = globalThis as typeof globalThis & { bastahFreeStarts?: { timer: ReturnType<typeof setTimeout> | null; running: boolean; tick: () => void } };
const loop = (ga.bastahFreeStarts ??= { timer: null, running: false, tick: () => {} });
loop.tick = () => void runSweep();
const later = (ms: number) => {
  loop.timer ??= setTimeout(() => {
    loop.timer = null;
    loop.tick();
  }, ms);
};

/** Makes sure this process sweeps (now, then every SWEEP_MS). Never waits. */
export function kickFreeStarts(): void {
  if (!loop.timer && !loop.running) later(1_000);
}

async function runSweep(): Promise<void> {
  if (loop.running) return;
  loop.running = true;
  try {
    /* the bell notices first, then their emails one at a time; a step that fails never stops the next, and the next
       sweep starts only after this one's emails */
    for (const step of [sweepFreeStarts, sweepRenewals, sendQueuedNotices])
      await step().catch((e) => console.error("[free start] sweep stopped, trying again in a minute:", (e as Error)?.message ?? e));
  } finally {
    loop.running = false;
    later(SWEEP_MS);
  }
}
