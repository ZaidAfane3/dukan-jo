import { cleanSetting, SETTING_DEFAULTS, type PlatformSettings, type SettingKey } from "@/components/diwan/platformSettings";
import type { QueryResultRow } from "pg";
import { db } from "./db";

/* The platform settings Diwan saves (platform_settings), read where the server charges or checks something: the ways
   to pay, Bastah Ship. Each value passes its rules again (a value an older version saved that no longer passes them
   counts as never saved), and a setting never saved gives its starting value, which is what the code did before Diwan. */

/** A connection to read through: a caller's own client (a transaction or a snapshot it holds), else the pool. A reader
    inside a held client must pass it: asking the pool for a second connection while one is held can wait for good once
    every connection is held the same way (server/closedMonths.ts inSnapshot, r2 PR #47). */
export type Reader = { query: (sql: string, params: unknown[]) => Promise<{ rows: QueryResultRow[] }> };

/** One setting as Bastah uses it now (`q`: the connection to read through, see Reader) */
export async function readSetting<K extends SettingKey>(key: K, q?: Reader): Promise<PlatformSettings[K]> {
  const { rows } = await (q ?? (await db())).query(`SELECT value FROM platform_settings WHERE key = $1`, [key]);
  const v = rows[0] ? (cleanSetting(key, rows[0].value) as PlatformSettings[K] | null) : null;
  return v ?? SETTING_DEFAULTS[key];
}

/** Several settings in one query (`q`: the connection to read through, see Reader) */
export async function readSettings<K extends SettingKey>(keys: readonly K[], q?: Reader): Promise<Pick<PlatformSettings, K>> {
  const { rows } = await (q ?? (await db())).query(`SELECT key, value FROM platform_settings WHERE key = ANY($1)`, [keys]);
  return Object.fromEntries(
    keys.map((k) => {
      const r = rows.find((x) => x.key === k);
      return [k, (r && cleanSetting(k, r.value)) ?? SETTING_DEFAULTS[k]];
    }),
  ) as Pick<PlatformSettings, K>;
}
