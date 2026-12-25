import { POPUP_NEXT, type PopupStatus } from "@/components/popupRules";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { cleanWhen } from "@/server/audience";
import { cleanPopup } from "@/server/popups";
import { changedMeanwhile, sameValue } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { plainParams } from "@/server/crypto";
import { onePopup } from "../rows";

export const dynamic = "force-dynamic";

/* a pop-up (its picture may be picture data), and the one the form was filled from with it */
const MAX = 1_400_000;
const idOk = (v: string) => /^\d{1,15}$/.test(v);

/* the pop-up, kept from any other change until the transaction ends; `words`: what the page sends as `was` */
async function locked(q: Parameters<Parameters<typeof inTransaction>[0]>[0], id: string) {
  const row = (await q.query(
    `SELECT template, slots, placement, audience, starts_at AS "startsAt", ends_at AS "endsAt", priority, status, title_en, now() AS clock FROM popups WHERE id = $1 FOR UPDATE`,
    [id],
  )).rows[0];
  const { status: _status, title_en: _title, clock: _clock, ...words } = row ?? {};
  return { row, words };
}
const refused = async (why: "missing" | "changed" | "step" | "over" | "endsAt", id: string) =>
  why === "missing" ? answer({ result: why }, 404)
  : why === "endsAt" ? answer({ result: "bad", field: why }, 400)
  : answer({ result: why, ...(why === "changed" ? { row: await onePopup(id) } : {}) }, 409);

/** Either { status } (the next step: draft → live → ended, and ended → live again), { restart: true, endsAt } (one of the
    past, ended or with its end passed, shows again from now: endsAt is a new end or null for none), or the whole pop-up
    as the form sends it, with `was`, the one it was filled from ("changed", 409, with the row as it is now, when another
    staff member changed it since: nothing is saved). A shop that already saw a pop-up does not see it again after an edit or a restart. Answers
    "ok", "bad" with the field, "missing", "step" (not a step it can take from here), "over" (its end has passed: change
    the end first). Going live or starting again sends `was` too, the pop-up as the list showed it (and `from`, its step
    there): changed since, it is "changed" and nobody sees it. Ending one is never refused for that. */
export const PATCH = staffRoute("announce", async (req, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const body = await readJson(req, MAX);
  if (!body) return answer({ result: "bad" }, 400);

  if (body.restart === true) {
    const endsAt = cleanWhen(body.endsAt);
    const out = await inTransaction(async (q) => {
      const { row: cur, words } = await locked(q, params.id);
      if (!cur) return "missing" as const;
      if (changedMeanwhile(body.was, words)) return "changed" as const;
      const over = !!cur.endsAt && cur.endsAt <= new Date();
      if (!(cur.status === "ended" || (cur.status === "live" && over))) return "step" as const;
      if (endsAt === undefined || (endsAt && endsAt <= new Date())) return "endsAt" as const;
      /* its start stays (so "new stores" still means the ones made since it first went out), unless it was ended before
         it began: then it starts now */
      await q.query(
        `UPDATE popups SET status = 'live', starts_at = LEAST(starts_at, now()), ends_at = $2, ended_at = NULL, ended_by = NULL,
                updated_by = $3, updated_at = now()
          WHERE id = $1`,
        [params.id, endsAt, me.id],
      );
      return cur;
    });
    if (typeof out === "string") return refused(out, params.id);
    await audit(req, me.id, "popup.restart", { type: "popup", id: params.id }, null, {
      title: out.title_en, from: out.status, before: { startsAt: out.startsAt, endsAt: out.endsAt }, endsAt,
    });
    return answer({ result: "ok" });
  }

  if ("status" in body) {
    const to = body.status as PopupStatus;
    const out = await inTransaction(async (q) => {
      const { row: cur, words } = await locked(q, params.id);
      if (!cur) return "missing" as const;
      if (to === "live" && (changedMeanwhile(body.was, words) || changedMeanwhile(body.from, cur.status))) return "changed" as const;
      if (!(POPUP_NEXT[cur.status as PopupStatus] ?? []).includes(to)) return "step" as const;
      if (to === "live" && cur.endsAt && cur.endsAt <= new Date()) return "over" as const;
      /* ending says when and by whom (Diwan's "Past" list); showing it again clears that */
      /* a draft released later than its start starts now: nobody could see it before, so "new stores" are the ones made from
         its release on (as an announcement's, announcements/[id]/route.ts); a start still to come stays */
      await q.query(
        `UPDATE popups SET status = $2, updated_by = $3, updated_at = now(),
                starts_at = CASE WHEN status = 'draft' AND $2 = 'live' THEN GREATEST(starts_at, now()) ELSE starts_at END,
                ended_at = CASE WHEN $2 = 'ended' THEN now() END, ended_by = CASE WHEN $2 = 'ended' THEN $3::bigint END
          WHERE id = $1`,
        [params.id, to, me.id],
      );
      return cur;
    });
    if (typeof out === "string") return refused(out, params.id);
    await audit(req, me.id, "popup.status", { type: "popup", id: params.id }, null, { title: out.title_en, from: out.status, to });
    return answer({ result: "ok" });
  }

  const p = await cleanPopup(body);
  if ("bad" in p) return answer({ result: "bad", field: p.bad }, 400);
  const c = p.columns;
  const out = await inTransaction(async (q): Promise<{ saved: PopupStatus } | "same" | "changed" | "missing" | "endsAt"> => {
    const { row, words: now } = await locked(q, params.id);
    if (!row) return "missing";
    const { status, clock } = row;
    /* one released already never moves back before its own start (or now, while it still waits for it), as an announcement */
    const earliest: Date | null = status === "draft" ? null : now.startsAt > clock ? clock : now.startsAt;
    if (earliest && p.startsAt < earliest) p.startsAt = earliest;
    const { columns: _columns, ...sent } = p;
    /* the same save sent again after a lost answer is already there */
    if (changedMeanwhile(body.was, now)) return sameValue(sent, now) ? "same" : "changed";
    if (p.endsAt && p.endsAt <= p.startsAt) return "endsAt";
    await q.query(
    `UPDATE popups SET template = $2, slots = $3, placement = $4, title_en = $5, title_ar = $6, body_en = $7, body_ar = $8, image = $9,
            button_en = $10, button_ar = $11, button_link = $12, audience = $13, starts_at = $14, ends_at = $15, priority = $16,
            updated_by = $17, updated_at = now()
      WHERE id = $1`,
    plainParams([params.id, p.template, JSON.stringify(p.slots), p.placement, c.titleEn, c.titleAr, c.bodyEn, c.bodyAr, c.image, c.buttonEn, c.buttonAr, c.buttonLink, JSON.stringify(p.audience), p.startsAt, p.endsAt, p.priority, me.id]),
    );
    return { saved: status };
  });
  if (out === "same") return answer({ result: "ok", row: await onePopup(params.id) });
  if (typeof out === "string") return refused(out, params.id);
  await audit(req, me.id, "popup.edit", { type: "popup", id: params.id }, null, { title: c.titleEn, template: p.template, placement: p.placement, audience: p.audience, status: out.saved });
  /* the row as the list shows it now, so Diwan can update it in the list at once */
  return answer({ result: "ok", row: await onePopup(params.id) });
});

/** Deletes a draft. A pop-up that was shown is ended instead, so its numbers stay. Answers "ok", "missing", "not-allowed". */
export const DELETE = staffRoute("announce", async (req, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const pool = await db();
  const { rows } = await pool.query(`DELETE FROM popups WHERE id = $1 AND status = 'draft' RETURNING title_en`, [params.id]);
  if (!rows[0]) {
    const exists = (await pool.query(`SELECT 1 FROM popups WHERE id = $1`, [params.id])).rowCount;
    return answer({ result: exists ? "not-allowed" : "missing" }, exists ? 409 : 404);
  }
  await audit(req, me.id, "popup.delete", { type: "popup", id: params.id }, null, { title: rows[0].title_en });
  return answer({ result: "ok" });
});
