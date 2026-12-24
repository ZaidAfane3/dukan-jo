import { db } from "@/server/db";

/** The names and links of the stores chosen one by one in these rows' audiences (announcements, pop-ups, pages), by id */
export async function chosenShops(rows: { audience?: { accounts?: unknown } | null }[]) {
  const ids = Array.from(new Set(rows.flatMap((r) => (Array.isArray(r.audience?.accounts) ? r.audience.accounts : []).map(String))));
  if (!ids.length) return {};
  const shops = await (await db()).query(
    `SELECT a.id, COALESCE(NULLIF(s.name, ''), a.name) AS name, s.slug FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = ANY($1::bigint[])`,
    [ids],
  );
  return Object.fromEntries(shops.rows.map((s) => [String(s.id), { name: s.name, slug: s.slug ?? null }]));
}
