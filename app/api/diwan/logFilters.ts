import { db } from "@/server/db";
import { jordanMoment } from "@/server/jordanSql";

/* What the two logs' routes share (activity, merchant-log): 50 lines at a time, the days they are read for and the one
   store they are narrowed to */

export const PAGE = 50;
export const ID = /^\d{1,18}$/;

/* a day that exists (from 1970): "2026-02-31" has the right shape but no such day (the database would refuse it, a 503) */
const realDay = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1970-01-01" && !isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Adds ?from= and ?to= (days, both included) to a log's query by its time column `at`; false when one is not a day, so
    the route answers 400 before any query. An empty value is no filter. */
export function addDays(q: URLSearchParams, at: string, add: (sql: string, v: unknown) => void): boolean {
  const from = q.get("from") ?? "";
  const to = q.get("to") ?? "";
  if ((from && !realDay(from)) || (to && !realDay(to))) return false;
  /* days in Jordan time (Diwan's dates are Amman's), not the database's own time zone */
  if (from) add(`${at} >= ${jordanMoment("?::date")}`, from);
  if (to) add(`${at} < ${jordanMoment("?::date + 1")}`, to);
  return true;
}

/** The name of the store a log is narrowed to (?shop=), or null */
export async function shopName(shop: string): Promise<string | null> {
  if (!ID.test(shop)) return null;
  const { rows } = await (await db()).query(`SELECT COALESCE(NULLIF(s.name, ''), a.name) AS name FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = $1`, [shop]);
  return rows[0]?.name ?? null;
}
