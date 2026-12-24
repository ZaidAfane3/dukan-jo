import { KIND_KEYS, SERVER_KEYS, type Kind, type Kinds } from "@/components/store/kinds";
import { startPages } from "../infoPages";
import { ownedThemes } from "../themeOwnership";
import type { Reader } from "./values";

/* The reads of the stores' saved values that go with other tables, or over many stores (values.ts: one store's own). The
   SQL texts below go into the caller's query, from names written in the code only, never anything a request brought. */

const NAME = /^[a-z_]+(\.[a-z_]+)?$/;
const KEY = /^seen-[a-z-]+$/;
const safe = (what: RegExp, s: string) => {
  if (!what.test(s)) throw new Error("not a name for a query");
  return s;
};

/** Joins one saved value of the row's store to a query, as `<as>.value` (NULL when it has none). `account`: the column with
    the account ("s.account_id"). More conditions of the join may follow (" AND ..."). */
export const joinSaved = (as: string, account: string, key: string) =>
  `LEFT JOIN store_data ${safe(NAME, as)} ON ${as}.account_id = ${safe(NAME, account)} AND ${as}.key = '${safe(KEY, key)}'`;

/** The same for the keys in one of the query's own parameters ("$2", a list): a row a key, as `<as>.key` and `<as>.value` */
export const joinSavedKeys = (as: string, account: string, param: string) =>
  `LEFT JOIN store_data ${safe(NAME, as)} ON ${as}.account_id = ${safe(NAME, account)} AND ${as}.key = ANY(${safe(/^\$\d+$/, param)}::text[])`;

/** When any of these values of the row's store was last saved, as an expression */
export const lastSavedSql = (account: string, keys: Iterable<string>) =>
  `(SELECT max(d.updated_at) FROM store_data d WHERE d.account_id = ${safe(NAME, account)} AND d.key = ANY('{${Array.from(keys, (k) => safe(KEY, k)).join(",")}}'::text[]))`;

/** The design and its draft (server/storeEnglish.ts reads the store's language from them, inside a checkout too) */
export async function savedDesigns(q: Reader, accountId: string): Promise<Map<string, unknown>> {
  const { rows } = await q.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key IN ('seen-storefront', 'seen-design-draft')`, [accountId]);
  return new Map(rows.map((r) => [r.key as string, r.value]));
}

/** One value of several stores: a row for each store that has it */
export async function savedOfStores(q: Reader, accountIds: readonly string[], key: string): Promise<{ accountId: string; value: string }[]> {
  const { rows } = await q.query(`SELECT account_id, value FROM store_data WHERE account_id = ANY($1::bigint[]) AND key = $2`, [accountIds, key]);
  return rows.map((r) => ({ accountId: String(r.account_id), value: r.value as string }));
}

/** One value of every store that has it */
export async function savedOfAll(q: Reader, key: string): Promise<{ accountId: string; value: string }[]> {
  const { rows } = await q.query(`SELECT account_id, value FROM store_data WHERE key = $1`, [key]);
  return rows.map((r) => ({ accountId: String(r.account_id), value: r.value as string }));
}

/** Which of these keys every store has: the names only, no value is opened */
export async function whoSaved(q: Reader, keys: readonly string[]): Promise<{ accountId: string; key: string }[]> {
  const { rows } = await q.query(`SELECT account_id, key FROM store_data WHERE key = ANY($1::text[]) ORDER BY account_id, key`, [keys]);
  return rows.map((r) => ({ accountId: String(r.account_id), key: r.key as string }));
}

/** These values of one store, with the number of its last change (values.ts bumpRev), read in one query so they match */
export async function savedAtRev(q: Reader, accountId: string, keys: readonly string[]): Promise<{ values: Map<string, string>; rev: number }> {
  const { rows } = await q.query(
    `SELECT d.key, d.value, (SELECT rev FROM store_rev WHERE account_id = $1) AS rev FROM (SELECT 1) one LEFT JOIN store_data d ON d.account_id = $1 AND d.key = ANY($2::text[])`,
    [accountId, keys],
  );
  return { values: new Map(rows.flatMap((r) => (r.key === null ? [] : [[r.key as string, r.value as string] as const]))), rev: Number(rows[0].rev ?? 0) };
}

/** What only the server knows of a kind, put in its value as it is read (GET /api/store/kinds). `saved`: the store has one. */
export const FILL: { readonly [K in Kind]?: (q: Reader, accountId: string, value: Kinds[K], saved: boolean) => Promise<Kinds[K]> } = {
  pages: async (q, id, value, saved) => (saved ? value : { list: await startPages(q, id), saved: false }),
  themes: async (q, id, value) => ({ ...value, owned: await ownedThemes(q, id) }),
};

/** What GET /api/store answers from: all a store saved (or only these keys), when each was last saved, and the newest
    store order (`rev`), read in the same query so it always matches the products and coupons. `rev` null: nothing saved.
    Never the kinds with their own way nor the server's own numbers (components/store/kinds.ts). */
export async function savedForPages(q: Reader, accountId: string, only: readonly string[]): Promise<{ rows: { key: string; value: string; at: number }[]; rev: number | null }> {
  const never = [...KIND_KEYS, ...SERVER_KEYS];
  const { rows } = await q.query(
    `SELECT key, value, (EXTRACT(EPOCH FROM updated_at) * 1000)::float8 AS t, (SELECT COALESCE(MAX(id), 0) FROM store_orders WHERE account_id = $1) AS rev
       FROM store_data WHERE account_id = $1 AND key <> ALL($2::text[])${only.length ? " AND key = ANY($3::text[])" : ""}`,
    only.length ? [accountId, never, only] : [accountId, never],
  );
  return { rows: rows.map((r) => ({ key: r.key as string, value: r.value as string, at: Math.round(Number(r.t)) })), rev: rows.length ? Number(rows[0].rev) : null };
}
