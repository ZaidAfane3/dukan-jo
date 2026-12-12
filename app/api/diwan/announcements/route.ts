import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { AUDIENCE_HAS, cleanAnnouncement } from "@/server/announce";
import { audit, can, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";

export const dynamic = "force-dynamic";

const PAST_PAGE = 20;
const ENDED = `(a.ends_at IS NOT NULL AND a.ends_at <= now())`;

/** The announcements still to come or showing (scheduled, live), newest first; or with ?view=past the ones that ended
    (by "End now" or their own end), the last to end first, 20 at a time (?page=). Each with how many shops it is for
    and how many read it, and the names of the shops chosen in each one. Ended ones stay so Diwan keeps their history. */
export const GET = staffRoute("announce", async (req, me) => {
  const pool = await db();
  const past = req.nextUrl.searchParams.get("view") === "past";
  const page = Math.max(1, Math.min(10_000, Number(req.nextUrl.searchParams.get("page")) || 1));
  const list = await pool.query(
      `SELECT a.*, st.name AS by,
              CASE WHEN a.starts_at > now() THEN 'scheduled' WHEN ${ENDED} THEN 'ended' ELSE 'live' END AS status,
              /* who pressed "End now": the column, or for one ended before it existed, the activity log's line for it */
              COALESCE(eb.name, (SELECT s2.name FROM audit_log l JOIN staff s2 ON s2.id = l.staff_id
                                  WHERE a.ended_by IS NULL AND a.ended_at IS NULL AND l.action = 'announcement.end'
                                    AND l.target_type = 'announcement' AND l.target_id = a.id::text AND l.at >= a.starts_at
                                  ORDER BY l.at DESC LIMIT 1)) AS ended_by_name,
              (SELECT count(*)::int FROM notification_reads r JOIN notifications n ON n.id = r.notification_id
                WHERE n.announcement_id = a.id AND n.account_id IS NULL) AS reads,
              (SELECT count(*)::int FROM accounts acc WHERE ${AUDIENCE_HAS("acc.id")}) AS reach
         FROM announcements a LEFT JOIN staff st ON st.id = a.created_by LEFT JOIN staff eb ON eb.id = a.ended_by
        WHERE ${past ? ENDED : `NOT ${ENDED}`}
        ORDER BY ${past ? "a.ends_at DESC, a.id DESC" : "a.created_at DESC"}
        LIMIT ${past ? PAST_PAGE : 200} OFFSET ${past ? (page - 1) * PAST_PAGE : 0}`,
  );
  const total = past ? (await pool.query(`SELECT count(*)::int AS n FROM announcements a WHERE ${ENDED}`)).rows[0].n : list.rows.length;
  const ids = Array.from(new Set(list.rows.flatMap((r) => (Array.isArray(r.audience?.accounts) ? r.audience.accounts : []).map(String))));
  const shops = ids.length
    ? (
        await pool.query(
          `SELECT a.id, COALESCE(NULLIF(s.name, ''), a.name) AS name, a.email FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = ANY($1::bigint[])`,
          [ids],
        )
      ).rows
    : [];
  const rows = list.rows.map((r) => ({
    id: String(r.id),
    titleEn: r.title_en, titleAr: r.title_ar, bodyEn: r.body_en, bodyAr: r.body_ar,
    audience: r.audience,
    banner: r.banner,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    createdAt: r.created_at,
    by: r.by,
    status: r.status,
    /* true when staff ended it early; false when it ran to the end it was given */
    endedEarly: !!r.ended_at || !!r.ended_by_name,
    endedBy: r.ended_by_name ?? null,
    reads: r.reads,
    reach: r.reach,
  }));
  return answer({
    result: "ok",
    /* a merchant's email is contact detail: only for staff who may open stores (not the Marketing role) */
    shops: Object.fromEntries(shops.map((s) => [String(s.id), { name: s.name, email: can(me, "shops.read") ? s.email : "" }])),
    /* the past list grows with "Load more" (rows, page, pages); the current one is all in one */
    ...(past ? { rows, page, pages: Math.max(1, Math.ceil(total / PAST_PAGE)) } : { announcements: rows }),
  });
});

/** Makes an announcement (and its one bell row, which every shop it is for reads from) */
export const POST = staffRoute("announce", async (req, staff) => {
  const body = await readJson(req, 50_000);
  if (!body) return answer({ result: "bad" }, 400);
  const a = await cleanAnnouncement(body);
  if ("bad" in a) return answer({ result: "bad", field: a.bad }, 400);
  const id = await inTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO announcements (title_en, title_ar, body_en, body_ar, audience, banner, starts_at, ends_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [a.titleEn, a.titleAr, a.bodyEn, a.bodyAr, JSON.stringify(a.audience), a.banner, a.startsAt, a.endsAt, staff.id],
    );
    await c.query(`INSERT INTO notifications (account_id, announcement_id, kind) VALUES (NULL, $1, 'announcement')`, [rows[0].id]);
    return String(rows[0].id);
  });
  await audit(req, staff.id, "announcement.create", { type: "announcement", id }, null, { title: a.titleEn, audience: a.audience, banner: a.banner });
  return answer({ result: "ok", id });
});
