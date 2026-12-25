import { answer } from "@/server/auth";
import { open } from "@/server/crypto";
import { db } from "@/server/db";
import { prepareShops, STATUS_SQL } from "@/server/shops";
import { staffRoute } from "@/server/staff";
import { jordanMoment, jordanClock } from "@/server/jordanSql";
import { SALE_MOVES_SQL } from "@/server/orderSql";

export const dynamic = "force-dynamic";

/* Diwan's first page (the redesign mock-up's dhome). All live, counts and totals only (Diwan never looks at
   a merchant's products, orders or customers):
   - the three "waiting" tiles: courier proofs to review, open tickets and new store reports, and (for the figures kept from before) bug reports and ideas and documents;
   - the main numbers (stores, new this week, active, published: opened to customers at least once);
   - sales across all stores in the period (7 or 30 days: one bar a day; all: the last 12 months, one bar a month), the
     total over the same days or months as the bars. Each sale is on the day it became one and each refund on the day it
     was given, as in the merchant's own figures (server/orderSql.ts SALE_MOVES_SQL), so a past day never changes;
   - the newest stores with their theme and setup steps, the three latest tickets, and the latest internal store note.
   period: 7 (default), 30 or all; it picks the sales and the new stores (the funnel card asks /api/diwan/funnel). */
export const GET = staffRoute("shops.read", async (req) => {
  await prepareShops();
  const raw = req.nextUrl.searchParams.get("period");
  const days = raw === "all" ? null : raw === "30" ? 30 : 7;
  const pool = await db();
  const unit = days ? "day" : "month";
  const steps = days ?? 12;
  /* the first bar's day or month, in Jordan's time */
  const first = `(date_trunc('${unit}', ${jordanClock("now()")}) - ($1::int - 1) * interval '1 ${unit}')`;
  const [shops, waiting, newest, sales, tickets, note] = await Promise.all([
    pool.query(`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE s.created_at > now() - interval '7 days')::int AS new_week,
             /* active: a store that isn't suspended and whose owner came in during the last 14 days (a suspended store is
                never counted as active, QA 169) */
             count(*) FILTER (WHERE s.last_seen_at > now() - interval '14 days' AND s.status <> 'suspended')::int AS active,
             count(*) FILTER (WHERE s.status = 'suspended')::int AS suspended,
             /* published: opened to customers at least once (opened_at). A store whose setup is saved but that waits
                closed for its merchant to open it («جاهز، لم يُفتح بعد», since 15 Dec 2026) is not counted */
             count(*) FILTER (WHERE s.opened_at IS NOT NULL)::int AS published
        FROM shops s`),
    pool.query(`
      /* tickets: the support tickets the Tickets page lists under "Needs work" (bug reports and ideas have their own
         board): every one not solved or closed. proofs: courier proofs waiting on Documents. */
      SELECT (SELECT count(*) FROM tickets WHERE kind = 'support' AND status NOT IN ('resolved', 'closed'))::int AS tickets,
             (SELECT count(*) FROM tickets WHERE kind IN ('bug', 'idea') AND status NOT IN ('resolved', 'closed'))::int AS feedback,
             /* the reports the Store reports page opens on: new, and the ones being checked */
             (SELECT count(*) FROM store_reports WHERE status IN ('new', 'checking'))::int AS reports,
             (SELECT count(*) FROM documents WHERE status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS documents,
             (SELECT count(*) FROM documents WHERE kind = 'courier_proof' AND status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS proofs`),
    pool.query(
      `SELECT s.account_id AS id, s.name, s.slug, s.theme_id, ct.name AS theme_name, s.created_at, s.setup_done, (${STATUS_SQL}) AS status
         FROM shops s LEFT JOIN catalog_themes ct ON ct.id = s.theme_id
        WHERE $1::int IS NULL OR s.created_at > now() - make_interval(days => $1::int)
        ORDER BY s.created_at DESC LIMIT 4`,
      [days],
    ),
    /* one bucket per day (or month) in Jordan's time, empty ones included, oldest first. The big number (sum) is the sum
       of the bars: the same calendar days (or months, for All: the last 12), not a rolling "now minus N days" */
    pool.query(
      `WITH b AS (
         SELECT generate_series(${first}, date_trunc('${unit}', ${jordanClock("now()")}), interval '1 ${unit}') AS at),
       m AS (
         SELECT date_trunc('${unit}', ${jordanClock("x.at")}) AS at, sum(x.amount) AS amount
           FROM ${SALE_MOVES_SQL(jordanMoment(first))} x GROUP BY 1)
       SELECT to_char(b.at, 'YYYY-MM-DD') AS at, COALESCE(m.amount, 0)::numeric(14, 3) AS total, COALESCE(sum(m.amount) OVER (), 0)::numeric(14, 3) AS sum
         FROM b LEFT JOIN m ON m.at = b.at ORDER BY b.at`,
      [steps],
    ),
    pool.query(`
      SELECT t.number, t.subject, t.status, t.updated_at, s.name AS store
        FROM tickets t LEFT JOIN shops s ON s.account_id = t.account_id
       WHERE t.kind = 'support' ORDER BY t.created_at DESC LIMIT 3`),
    pool.query(`
      SELECT n.body, n.created_at, st.name AS author, s.name AS store, s.account_id AS shop
        FROM shop_notes n LEFT JOIN staff st ON st.id = n.staff_id LEFT JOIN shops s ON s.account_id = n.account_id
       ORDER BY n.created_at DESC LIMIT 1`),
  ]);
  const k = shops.rows[0];
  const n = note.rows[0];
  return answer({
    result: "ok",
    period: days ? String(days) : "all",
    total: k.total,
    newWeek: k.new_week,
    active: k.active,
    /* quiet: not suspended, and no visit from the owner for 14 days or more */
    inactive: k.total - k.suspended - k.active,
    suspended: k.suspended,
    published: k.published,
    waiting: waiting.rows[0],
    newest: newest.rows,
    sales: { total: sales.rows[0].sum, unit, bars: sales.rows.map((r) => ({ at: r.at, total: r.total })) },
    tickets: tickets.rows,
    note: n ? { body: open(n.body) ?? "", created_at: n.created_at, author: n.author, store: n.store, shop: String(n.shop) } : null,
  });
});
