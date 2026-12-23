import type { QueryResultRow } from "pg";
import { seal } from "../crypto";

/* THE STORE'S SAVED VALUES. Everything a merchant's store saves (setup, design, products, his own orders, settings) is
   one sealed row a key in store_data. This folder (server/store) is the only place that names that table, so how the
   values are kept can change here and nowhere else (server/store/onlyHere.test.ts fails when another file does):
   - values.ts: one store's values, read and written through the caller's own connection;
   - read.ts: the reads that join them to other tables, or look at many stores;
   - save.ts and rules/: a merchant's save (PUT /api/store) and its rules, one file a kind.
   The values come back opened (server/db.ts opens every answer) and are sealed here on the way in, always with their
   plain length, which is what the size limit counts. No lock is taken here but the row locks asked for ("hold"): the
   store-order lock (71002, server/storeOrders.ts shopLock) and then the save lock (71004, saveLock) are the caller's. */

export type Reader = { query: (sql: string, params: unknown[]) => Promise<{ rows: QueryResultRow[]; rowCount?: number | null }> };
type Id = string | number;
/** "hold": the rows stay locked until the caller's transaction ends (FOR UPDATE) */
type Hold = "hold";

/** One of a store's saved values, or null when it has none */
export async function savedValue(q: Reader, accountId: Id, key: string, hold?: Hold): Promise<string | null> {
  const { rows } = await q.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2${hold ? " FOR UPDATE" : ""}`, [accountId, key]);
  return (rows[0]?.value as string | undefined) ?? null;
}

/** Several of a store's saved values, by key; one it does not have is not in the map */
export async function savedValues(q: Reader, accountId: Id, keys: readonly string[], hold?: Hold): Promise<Map<string, string>> {
  const { rows } = await q.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])${hold ? " FOR UPDATE" : ""}`, [accountId, keys]);
  return new Map(rows.map((r) => [r.key as string, r.value as string]));
}

/** Every value a store has saved, without the keys (server/media.ts: which files are in use) */
export async function everySavedValue(q: Reader, accountId: Id): Promise<unknown[]> {
  const { rows } = await q.query(`SELECT value FROM store_data WHERE account_id = $1`, [accountId]);
  return rows.map((r) => r.value);
}

/** Which of these keys the store has */
export async function savedKeys(q: Reader, accountId: Id, keys: readonly string[]): Promise<Set<string>> {
  const { rows } = await q.query(`SELECT key FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [accountId, keys]);
  return new Set(rows.map((r) => r.key as string));
}

/** How much a store keeps, in characters as the merchant saved them (not the longer sealed text), its keys' names too */
export async function savedSize(q: Reader, accountId: Id): Promise<number> {
  const { rows } = await q.query(`SELECT COALESCE(SUM(length(key) + COALESCE(plain_len, length(value))), 0)::bigint AS total FROM store_data WHERE account_id = $1`, [accountId]);
  return Number(rows[0].total);
}

/** Saves several values in one statement (a save can hold up to 500), so the caller's locks are held for one round trip,
    not one per key. No key twice. */
export async function putValues(q: Reader, accountId: Id, set: readonly (readonly [string, string])[]): Promise<void> {
  if (!set.length) return;
  await q.query(
    `INSERT INTO store_data (account_id, key, value, plain_len)
     SELECT $1, t.k, t.v, t.n FROM unnest($2::text[], $3::text[], $4::int[]) AS t(k, v, n)
     ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value, plain_len = EXCLUDED.plain_len, updated_at = now()`,
    [accountId, set.map(([k]) => k), set.map(([, v]) => seal(v)), set.map(([, v]) => v.length)],
  );
}

/** Saves one value, whether the store had it or not */
export const putValue = (q: Reader, accountId: Id, key: string, value: string): Promise<void> => putValues(q, accountId, [[key, value]]);

/** Saves a value the store already has; one it does not have is not made */
export async function changeValue(q: Reader, accountId: Id, key: string, value: string): Promise<void> {
  await q.query(`UPDATE store_data SET value = $3, plain_len = $4, updated_at = now() WHERE account_id = $1 AND key = $2`, [accountId, key, seal(value), value.length]);
}

/** Saves a value only when the store has none under that key; false when it has one (it stays as it is) */
export async function addValue(q: Reader, accountId: Id, key: string, value: string): Promise<boolean> {
  const done = await q.query(`INSERT INTO store_data (account_id, key, value, plain_len) VALUES ($1, $2, $3, $4) ON CONFLICT (account_id, key) DO NOTHING`, [accountId, key, seal(value), value.length]);
  return !!done.rowCount;
}

export async function removeValues(q: Reader, accountId: Id, keys: readonly string[]): Promise<void> {
  if (keys.length) await q.query(`DELETE FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [accountId, keys]);
}

/** A value with a mark of this very version of it, for a change made with no lock held in between: replaceValue saves only
    while the mark still fits (nothing saved it since) */
export async function markedValue(q: Reader, accountId: Id, key: string): Promise<{ value: string; mark: string } | null> {
  const { rows } = await q.query(`SELECT value, xmin::text AS mark FROM store_data WHERE account_id = $1 AND key = $2`, [accountId, key]);
  return rows[0] && typeof rows[0].value === "string" ? { value: rows[0].value, mark: String(rows[0].mark) } : null;
}
export async function replaceValue(q: Reader, accountId: Id, key: string, value: string, mark: string): Promise<boolean> {
  const done = await q.query(`UPDATE store_data SET value = $3, plain_len = $4, updated_at = now() WHERE account_id = $1 AND key = $2 AND xmin::text = $5`, [accountId, key, seal(value), value.length, mark]);
  return !!done.rowCount;
}

/** One more change of this store's values, inside the change's own transaction, as its last step: gives its number */
export async function bumpRev(q: Reader, accountId: Id): Promise<number> {
  const { rows } = await q.query(`INSERT INTO store_rev (account_id, rev) VALUES ($1, 1) ON CONFLICT (account_id) DO UPDATE SET rev = store_rev.rev + 1 RETURNING rev`, [accountId]);
  return Number(rows[0].rev);
}
export async function revNow(q: Reader, accountId: Id): Promise<number> {
  const { rows } = await q.query(`SELECT rev FROM store_rev WHERE account_id = $1`, [accountId]);
  return Number(rows[0]?.rev ?? 0);
}

/** One save of the account's values at a time (71004): a lock that exists before any row does. Always taken after the
    store-order lock (71002, server/storeOrders.ts shopLock), never the other way round. (server/shops.ts syncShopLocked
    takes the same one for longer than a transaction.) */
export const saveLock = (q: Reader, accountId: Id) => q.query(`SELECT pg_advisory_xact_lock(71004, ($1::bigint % 2147483647)::int)`, [accountId]);
