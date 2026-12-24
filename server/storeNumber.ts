/* The store number (owner, 14 Dec 2026): each store's own random 5-digit number, 10000-99999, never shared with another
   store. It is the number on his Bastah Card and the one he writes in his bank or CliQ transfer note so Bastah knows who
   paid; Diwan's staff find a store by it. It is not the store's id: links and everything inside use account_id.
   The picking itself is the database's give_store_number (server/schema.ts), so it also works inside a transaction
   (sign-up): a number another store took at the same moment is caught there and another one is tried. */

import type { QueryResultRow } from "pg";
import { latin } from "@/components/digits";

type Query = { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> };

/** Gives the store a free store number if it has none yet (call it each time a shop row is made). Returns its number,
 *  or null when there is no shop row for this account. */
export async function giveStoreNumber(q: Query, accountId: string | number): Promise<number | null> {
  const { rows } = await q.query(`SELECT give_store_number($1) AS n`, [accountId]);
  return rows[0]?.n == null ? null : Number(rows[0].n);
}

/** The store number as it is shown and typed: its 5 digits, or "" when there is none */
export function storeNumberText(n: unknown): string {
  return n == null || n === "" ? "" : String(n);
}

/** What staff typed to find a store, read as a store number: 5 digits, a "#" before them allowed («#48213»). Null when
 *  it is not one. */
export function readStoreNumber(s: string): number | null {
  const m = /^#?\s*(\d{5})$/.exec(latin(s).trim());
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 10000 && n <= 99999 ? n : null;
}
