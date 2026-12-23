import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { audit, staffRoute } from "@/server/staff";
import { cleanLine, cleanLines } from "@/components/safe";
import { plainParams } from "@/server/crypto";
import { sameValue } from "@/server/sameSetting";
import { inTransaction } from "@/server/tickets";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

/* Ready answers staff put into the reply box: platform_settings 'canned_replies' = [{ title, body_en, body_ar }] */
type Canned = { title: string; body_en: string; body_ar: string };
const KEY = "canned_replies";

export const GET = staffRoute("tickets", async () => {
  const { rows } = await (await db()).query(`SELECT value FROM platform_settings WHERE key = $1`, [KEY]);
  return answer({ result: "ok", replies: Array.isArray(rows[0]?.value) ? rows[0].value : [] });
});

/** Saves the whole list: { replies: [{ title, body_en, body_ar }] } (at most 50; each needs a title and one text).
    `was`: the list he opened. Another one saved since is never written over: 409 "changed" with it. */
export const PUT = staffRoute("tickets", async (req, staff) => {
  const body = await readJson(req, 600_000);
  if (!body || !Array.isArray(body.replies) || body.replies.length > 50) return answer({ result: "bad" }, 400);
  const replies: Canned[] = [];
  for (const r of body.replies as Record<string, unknown>[]) {
    const c = { title: cleanLine(r?.title, STAFF_TEXT.cannedTitle), body_en: cleanLines(r?.body_en, STAFF_TEXT.cannedBody), body_ar: cleanLines(r?.body_ar, STAFF_TEXT.cannedBody) };
    if (!c.title || (!c.body_en && !c.body_ar)) return answer({ result: "bad" }, 400);
    replies.push(c);
  }
  const done = await inTransaction(async (c) => {
    /* the row exists before it is locked, so a first save is locked too */
    await c.query(`INSERT INTO platform_settings (key, value) VALUES ($1, '[]') ON CONFLICT (key) DO NOTHING`, [KEY]);
    const saved = (await c.query(`SELECT value FROM platform_settings WHERE key = $1 FOR UPDATE`, [KEY])).rows[0]?.value;
    const now = Array.isArray(saved) ? saved : [];
    /* the same save sent again (its first answer was lost) is already kept */
    if (!sameValue(body.was, now)) return sameValue(replies, now) ? { again: true } : { newer: now };
    await c.query(`UPDATE platform_settings SET value = $2, updated_by = $3, updated_at = now() WHERE key = $1`, plainParams([KEY, JSON.stringify(replies), staff.id]));
    return {};
  });
  if (done.newer) return answer({ result: "changed", replies: done.newer }, 409);
  if (done.again) return answer({ result: "ok", replies });
  await audit(req, staff.id, "tickets.canned.save", { type: "setting", id: KEY }, null, { count: replies.length });
  return answer({ result: "ok", replies });
});
