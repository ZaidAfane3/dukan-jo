/* The watermarks of a store's closed months, read from the database (closed months, owner 20 Dec 2026, C2). The rule
   that uses them is one function, components/closedMonths.ts markedAt: a change whose time falls in a closed month but
   that the month's closing did not see (its id above the month's mark) counts in a later month, never in none and never
   in two. Every reader of the changes the closed months count (status history, refunds, payments and their corrections,
   objections) moves each change's time through it: server/reportData.ts orderFactsFor and server/commission.ts
   historyOrdersOf, paymentEntriesOf and objectionRowsOf. */

import { cleanMarks, monthSpan, type MarkBook, type MonthKey, type MonthMarks } from "@/components/closedMonths";
import type { Q } from "./commission";

const parse = (v: unknown): unknown => {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** Every closed month of a store with the moment it closed and its marks, oldest first (a month saved without marks
    moves nothing) */
export async function markBook(accountId: string | number, c: Q): Promise<MarkBook> {
  const { rows } = await c.query(`SELECT month, closed_at, marks FROM closed_months WHERE account_id = $1 AND marks IS NOT NULL ORDER BY month`, [accountId]);
  const out: { month: MonthKey; closedAt: number; marks: MonthMarks }[] = [];
  for (const r of rows) {
    const marks = cleanMarks(parse(r.marks));
    if (marks) out.push({ month: String(r.month), closedAt: new Date(r.closed_at).getTime(), marks });
  }
  return out;
}

/** The book given, or the store's read now */
export const bookOf = async (accountId: string | number, c: Q, given?: MarkBook | null): Promise<MarkBook> => given ?? (await markBook(accountId, c));

/** What a closing of `month` sees, read in the closing's own snapshot (server/closedMonths.ts): the highest id of each
    kind of change of the store, and the refunds undone and objections answered inside the month */
export async function readMarks(accountId: string | number, month: MonthKey, c: Q): Promise<MonthMarks> {
  const span = monthSpan(month);
  const [max, lists] = await Promise.all([
    c.query(
      `SELECT (SELECT COALESCE(max(id), 0) FROM order_status_history WHERE account_id = $1) AS h,
              (SELECT COALESCE(max(id), 0) FROM order_refunds WHERE account_id = $1) AS r,
              (SELECT COALESCE(max(id), 0) FROM payments WHERE account_id = $1) AS p,
              (SELECT COALESCE(max(id), 0) FROM payment_edits WHERE account_id = $1) AS e,
              (SELECT COALESCE(max(id), 0) FROM commission_objections WHERE account_id = $1) AS o`,
      [accountId],
    ),
    c.query(
      `SELECT 'u' AS k, id FROM order_refunds WHERE account_id = $1 AND undone_at >= $2 AND undone_at < $3
       UNION ALL
       SELECT 'a' AS k, id FROM commission_objections WHERE account_id = $1 AND reviewed_at >= $2 AND reviewed_at < $3`,
      [accountId, new Date(span.from), new Date(span.to)],
    ),
  ]);
  const m = max.rows[0] ?? {};
  const n = (v: unknown) => Number(v ?? 0) || 0;
  return {
    h: n(m.h),
    r: n(m.r),
    p: n(m.p),
    e: n(m.e),
    o: n(m.o),
    u: lists.rows.filter((x) => x.k === "u").map((x) => Number(x.id)),
    a: lists.rows.filter((x) => x.k === "a").map((x) => Number(x.id)),
  };
}
