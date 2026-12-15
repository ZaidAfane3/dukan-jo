import { answer } from "@/server/auth";
import { open } from "@/server/crypto";
import { db } from "@/server/db";
import { prepareShops, REAL_STORE_ORDER, STATUS_SQL } from "@/server/shops";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* A store order that is a sale, as the merchant's Home counts one (server/shops.ts STORE_ORDERS_SQL): cash once
   delivered, card or CliQ once its payment was marked received and it was not cancelled or refunded */
const SALE = `((o.payment_method NOT IN ('card', 'cliq') AND o.status = 'delivered')
   OR (o.payment_method IN ('card', 'cliq') AND o.payment_status = 'paid' AND o.status NOT IN ('cancelled', 'refunded')))`;

/* Diwan's first page (the redesign mock-up's dhome, html:1315-1318). All live, counts and totals only (Diwan never looks at
   a merchant's products, orders or customers):
   - the four "waiting" tiles: commission payments merchants sent to confirm, courier proofs to review, open tickets and
     new store reports, and (for the figures kept from before) bug reports and ideas and documents;
   - the main numbers (stores, new this week, active, published: opened to customers at least once);
   - sales across all stores in the period (7 or 30 days: one bar a day; all: the last 12 months, one bar a month), the
     total over the same days or months as the bars;
   - the newest stores with their theme and setup steps, the three latest tickets, and the latest internal store note.
   period: 7 (default), 30 or all; it picks the sales and the new stores (the funnel card asks /api/diwan/funnel). */
export const GET = staffRoute("shops.read", async (req) => {
  await prepareShops();
  const raw = req.nextUrl.searchParams.get("period");
  const days = raw === "all" ? null : raw === "30" ? 30 : 7;
  const pool = await db();
  const unit = days ? "day" : "month";
  const steps = days ?? 12;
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
         board): every one not solved or closed. payments: the commission payments merchants sent that wait for the team
         (the Payments page's queue). proofs: courier proofs waiting on Documents. */
      SELECT (SELECT count(*) FROM tickets WHERE kind = 'support' AND status NOT IN ('resolved', 'closed'))::int AS tickets,
             (SELECT count(*) FROM tickets WHERE kind IN ('bug', 'idea') AND status NOT IN ('resolved', 'closed'))::int AS feedback,
             (SELECT count(*) FROM store_reports WHERE status = 'new')::int AS reports,
             (SELECT count(*) FROM documents WHERE status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS documents,
             (SELECT count(*) FROM documents WHERE kind = 'courier_proof' AND status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS proofs,
             (SELECT count(*) FROM commission_notices WHERE status = 'waiting')::int AS payments`),
    pool.query(
      `SELECT s.account_id AS id, s.name, s.slug, s.theme_id, ct.name AS theme_name, s.created_at, s.setup_done, (${STATUS_SQL}) AS status
         FROM shops s LEFT JOIN catalog_themes ct ON ct.id = s.theme_id
        WHERE $1::int IS NULL OR s.created_at > now() - make_interval(days => $1::int)
        ORDER BY s.created_at DESC LIMIT 4`,
      [days],
    ),
    /* one bucket per day (or month) in Jordan's time, empty ones included, oldest first */
    pool.query(
      `WITH b AS (
         SELECT generate_series(date_trunc('${unit}', now() AT TIME ZONE 'Asia/Amman') - ($1::int - 1) * interval '1 ${unit}',
                                date_trunc('${unit}', now() AT TIME ZONE 'Asia/Amman'), interval '1 ${unit}') AS at)
       SELECT b.at, COALESCE(sum(o.total), 0)::numeric(14, 3) AS total
         FROM b LEFT JOIN store_orders o ON date_trunc('${unit}', o.created_at AT TIME ZONE 'Asia/Amman') = b.at AND ${SALE} AND ${REAL_STORE_ORDER()}
        GROUP BY b.at ORDER BY b.at`,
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
  /* the big number is the sum of the bars: the same calendar days (or months, for All: the last 12) in Jordan's time,
     not a rolling "now minus N days" that would take in part of a day no bar shows */
  const total = await pool.query(
    `SELECT COALESCE(sum(o.total), 0)::numeric(14, 3) AS total FROM store_orders o
      WHERE ${SALE} AND ${REAL_STORE_ORDER()}
        AND o.created_at AT TIME ZONE 'Asia/Amman' >= date_trunc('${unit}', now() AT TIME ZONE 'Asia/Amman') - ($1::int - 1) * interval '1 ${unit}'`,
    [steps],
  );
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
    sales: { total: total.rows[0].total, unit, bars: sales.rows.map((r) => ({ at: r.at, total: r.total })) },
    tickets: tickets.rows,
    note: n ? { body: open(n.body) ?? "", created_at: n.created_at, author: n.author, store: n.store, shop: String(n.shop) } : null,
  });
});
