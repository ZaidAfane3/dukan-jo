import type { QueryResultRow } from "pg";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { cleanAnnouncement } from "@/server/announce";
import { cleanWhen } from "@/server/audience";
import { changedMeanwhile, sameValue } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { plainParams } from "@/server/crypto";
import { oneAnnouncement } from "../rows";

export const dynamic = "force-dynamic";

const idOf = (v: string | undefined) => (/^\d{1,15}$/.test(v ?? "") ? v! : null);
/* the announcement, kept from any other change until the transaction ends, and what the page sends of it as `was` */
const LOCKED = `SELECT draft, title_en, title_ar, body_en, body_ar, audience, banner, starts_at, ends_at, now() AS clock FROM announcements WHERE id = $1 FOR UPDATE`;
const wordsOf = (r: QueryResultRow) => ({
  draft: r.draft, titleEn: r.title_en, titleAr: r.title_ar, bodyEn: r.body_en, bodyAr: r.body_ar, audience: r.audience, banner: r.banner,
  startsAt: r.starts_at, endsAt: r.ends_at,
});

/** Edits an announcement (the shops that already read it keep their read). A draft can be saved again as a draft
    ({ draft: true }) or published (anything else). One already published never goes back to being a draft: merchants may
    have seen it. Publishing a draft dates it from now at the earliest, so it is at the top of the bell, not where it was
    first written.
    `was`: the announcement the form was filled from (the page's wordsOf); 409 "changed" with the row as it is
    now when another staff member edited, published or ended it since, and nothing is saved. */
export const PUT = staffRoute("announce", async (req, staff, ctx) => {
  const id = idOf(ctx.params.id);
  const body = await readJson(req, 100_000);
  if (!id || !body) return answer({ result: "bad" }, 400);
  const draft = body.draft === true;
  const a = await cleanAnnouncement(body, draft);
  if ("bad" in a) return answer({ result: "bad", field: a.bad }, 400);
  const out = await inTransaction(async (c): Promise<"none" | "draft" | "endsAt" | "same" | "changed" | { wasDraft: boolean }> => {
    const was = (await c.query(LOCKED, [id])).rows[0];
    if (!was) return "none";
    const now = wordsOf(was);
    if (changedMeanwhile(body.was, now)) {
      /* the same save sent again after a lost answer is already there (one sent with a start already passed was kept at
         a later one, below, so that start is not compared) */
      const start = !draft && a.startsAt <= was.clock && a.startsAt < was.starts_at ? { startsAt: null } : {};
      return sameValue({ ...a, draft, ...start }, { ...now, ...start }) ? "same" : "changed";
    }
    if (draft && !was.draft) return "draft";
    /* it never starts before it goes out: publishing a draft starts it now at the earliest, and one published already
       never moves back before its own start (or now, while it still waits for it). Its end must be after that: a draft
       whose end has passed while it waited would go straight to Past and no merchant would ever see it */
    const earliest: Date = was.draft || was.starts_at > was.clock ? was.clock : was.starts_at;
    const startsAt = !draft && a.startsAt < earliest ? earliest : a.startsAt;
    if (!draft && a.endsAt && a.endsAt <= startsAt) return "endsAt";
    await c.query(
      `UPDATE announcements SET title_en = $2, title_ar = $3, body_en = $4, body_ar = $5, audience = $6, banner = $7,
              starts_at = $8::timestamptz,
              ends_at = $9, draft = $10,
              /* an edit that puts its end back in the future makes it current again: no longer "ended early" */
              ended_at = CASE WHEN $9::timestamptz IS NULL OR $9::timestamptz > now() THEN NULL ELSE ended_at END,
              ended_by = CASE WHEN $9::timestamptz IS NULL OR $9::timestamptz > now() THEN NULL ELSE ended_by END
        WHERE id = $1`,
      plainParams([id, a.titleEn, a.titleAr, a.bodyEn, a.bodyAr, JSON.stringify(a.audience), a.banner, startsAt, a.endsAt, draft]),
    );
    return { wasDraft: was.draft };
  });
  if (out === "none") return answer({ result: "none" }, 404);
  if (out === "draft" || out === "endsAt") return answer({ result: "bad", field: out }, 400);
  if (out === "same") return answer({ result: "ok", row: await oneAnnouncement(id) });
  if (out === "changed") return answer({ result: "changed", row: await oneAnnouncement(id) }, 409);
  /* a draft published now is its first time out, so the log says "created" for it, like a new one published at once */
  await audit(req, staff.id, out.wasDraft && !draft ? "announcement.create" : "announcement.edit", { type: "announcement", id }, null, {
    title: a.titleEn || a.titleAr, audience: a.audience, banner: a.banner, ...(draft ? { draft: true } : {}),
  });
  /* the row as the list shows it now, so Diwan can update it in the list at once */
  return answer({ result: "ok", row: await oneAnnouncement(id) });
});

/** Ends an announcement now: { end: true }. The row stays (Diwan's "Past" list), with when and by whom.
    Or starts an ended one again: { restart: true, endsAt } (endsAt: a new end, or null for none). It goes out again
    from now, so it is at the top of the bell (restarted_at); the shops that already read or closed it keep their read,
    so they are not told again. `was` with it: the announcement as the list showed it; 409 "changed" with the row as it is
    now when another staff member changed it since. Answers "ok", "bad" (with field "endsAt"), "none" (not found, or not in
    a state for that). */
export const PATCH = staffRoute("announce", async (req, staff, ctx) => {
  const id = idOf(ctx.params.id);
  const body = await readJson(req, 100_000);
  if (!id || (body?.end !== true && body?.restart !== true)) return answer({ result: "bad" }, 400);
  const pool = await db();

  if (body.restart === true) {
    const endsAt = cleanWhen(body.endsAt);
    if (endsAt === undefined || (endsAt && endsAt <= new Date())) return answer({ result: "bad", field: "endsAt" }, 400);
    /* only one that has ended: a live or scheduled one is changed with Edit. Its start stays (as a pop-up's does), so
       "new stores" still reaches the stores it already reached, made since it first went out; the bell dates it from
       restarted_at instead, so it is at the top again */
    const rows = await inTransaction(async (c) => {
      const cur = (await c.query(LOCKED, [id])).rows[0];
      if (cur && changedMeanwhile(body.was, wordsOf(cur))) return null;
      const done = await c.query(
        `UPDATE announcements n SET starts_at = LEAST(n.starts_at, now()), restarted_at = now(), ends_at = $2, ended_at = NULL, ended_by = NULL
           FROM announcements o
          WHERE n.id = $1 AND o.id = n.id AND NOT n.draft AND n.ends_at IS NOT NULL AND n.ends_at <= now()
          RETURNING n.title_en, n.title_ar, o.starts_at AS was_start, o.ends_at AS was_end`,
        [id, endsAt],
      );
      return done.rows;
    });
    if (!rows) return answer({ result: "changed", row: await oneAnnouncement(id) }, 409);
    if (!rows[0]) return answer({ result: "none" }, 404);
    /* the run before, so the activity log keeps when it ran the first time */
    await audit(req, staff.id, "announcement.restart", { type: "announcement", id }, null, {
      title: rows[0].title_en || rows[0].title_ar, before: { startsAt: rows[0].was_start, endsAt: rows[0].was_end }, endsAt,
    });
    return answer({ result: "ok" });
  }

  const { rows } = await pool.query(
    `UPDATE announcements SET ends_at = now(), starts_at = LEAST(starts_at, now()), ended_at = now(), ended_by = $2
      WHERE id = $1 AND NOT draft AND (ends_at IS NULL OR ends_at > now()) RETURNING title_en, title_ar`,
    [id, staff.id],
  );
  if (!rows[0]) return answer({ result: "none" }, 404);
  /* the title, so the activity log says which announcement ended */
  await audit(req, staff.id, "announcement.end", { type: "announcement", id }, null, { title: rows[0].title_en || rows[0].title_ar });
  return answer({ result: "ok" });
});

/** Deletes an announcement (its bell row and reads go with it) */
export const DELETE = staffRoute("announce", async (req, staff, ctx) => {
  const id = idOf(ctx.params.id);
  if (!id) return answer({ result: "bad" }, 400);
  const { rows } = await (await db()).query(`DELETE FROM announcements WHERE id = $1 RETURNING title_en, title_ar`, [id]);
  if (!rows[0]) return answer({ result: "none" }, 404);
  await audit(req, staff.id, "announcement.delete", { type: "announcement", id }, null, { title: rows[0].title_en || rows[0].title_ar });
  return answer({ result: "ok" });
});
