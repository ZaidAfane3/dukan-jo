import type { NextRequest } from "next/server";
import { PAGE_NEXT, PAGE_STATUSES, type PageStatus } from "@/components/bastahPageRules";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { cleanPage, PAGE_COLUMNS, type PageInput } from "@/server/bastahPages";
import { changedMeanwhile, sameFields } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { plainParams } from "@/server/crypto";
import { onePage } from "../rows";

export const dynamic = "force-dynamic";

/* the words, and the ones the form was filled from with them */
const MAX = 240_000;
const idOk = (id: string) => /^\d{1,15}$/.test(id);

/* One page. PATCH changes only what is sent: its words, address (slug), place, "in the menu", audience, and/or
   { status } (the next step: draft → live → hidden; hidden → live or back to draft). Going live, and an edit of
   one that is live, needs its text in both languages. `was`: the words the form was filled from. Answers "ok", "bad" with
   the field, "missing", "taken", "step", "not-ready" with the field, "changed" (409, with the row as it is now: another
   staff member changed its words since, and nothing is saved). Going live sends `was` too, the page as the list showed it
   (and `from`, its step there), and is refused the same way; hiding it or back to a draft never is. */
export const PATCH = staffRoute("announce", async (req: NextRequest, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const body = await readJson(req, MAX);
  if (!body) return answer({ result: "bad" }, 400);
  const p = await cleanPage(body, true);
  if ("bad" in p) return answer({ result: "bad", field: p.bad }, 400);
  let status: PageStatus | null = null;
  if ("status" in body) {
    status = PAGE_STATUSES.includes(body.status as PageStatus) ? (body.status as PageStatus) : null;
    if (!status) return answer({ result: "bad", field: "status" }, 400);
  }
  const keys = Object.keys(p) as (keyof PageInput)[];

  type Out = { no: "missing" | "step" | "changed" | "same" } | { no: "not-ready"; field: string } | { cur: Record<string, unknown> };
  let out: Out;
  try {
    out = await inTransaction(async (c): Promise<Out> => {
      const cur = (await c.query(`SELECT * FROM dukkan_pages WHERE id = $1 FOR UPDATE`, [params.id])).rows[0];
      if (!cur) return { no: "missing" };
      const goesLive = status === "live";
      if (status === cur.status) status = null;
      else if (status && !PAGE_NEXT[cur.status as PageStatus].includes(status)) return { no: "step" };
      const now = Object.fromEntries(Object.entries(PAGE_COLUMNS).map(([k, col]) => [k, cur[col]]));
      /* the same save sent again after a lost answer is already there */
      if ((keys.length || goesLive) && changedMeanwhile(body.was, now)) return { no: keys.length && !status && sameFields(p, now, keys) ? "same" : "changed" };
      if (goesLive && status && changedMeanwhile(body.from, cur.status)) return { no: "changed" };
      if ((status ?? cur.status) === "live" && (status || keys.length)) {
        if (!(p.bodyEn ?? cur.body_en)) return { no: "not-ready", field: "bodyEn" };
        if (!(p.bodyAr ?? cur.body_ar)) return { no: "not-ready", field: "bodyAr" };
      }
      if (!keys.length && !status) return { no: "same" };
      const sets = keys.map((k, i) => `${PAGE_COLUMNS[k]} = $${i + 2}`);
      const values: unknown[] = keys.map((k) => (k === "audience" ? JSON.stringify(p[k]) : p[k]));
      if (status) {
        values.push(status);
        sets.push(`status = $${values.length + 1}`);
        if (status === "live") sets.push(`published_at = COALESCE(published_at, now())`);
      }
      values.push(me.id);
      sets.push(`updated_by = $${values.length + 1}`, `updated_at = now()`);
      await c.query(`UPDATE dukkan_pages SET ${sets.join(", ")} WHERE id = $1`, plainParams([params.id, ...values]));
      return { cur };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return answer({ result: "taken", field: "slug" }, 409);
    throw e;
  }
  if ("no" in out) {
    if (out.no === "missing") return answer({ result: "missing" }, 404);
    if (out.no === "step") return answer({ result: "step" }, 409);
    if (out.no === "not-ready") return answer({ result: "not-ready", field: out.field }, 409);
    return out.no === "changed" ? answer({ result: "changed", row: await onePage(params.id) }, 409) : answer({ result: "ok", row: await onePage(params.id) });
  }
  const { cur } = out;
  /* both titles, so the activity log names the page in the staff's language even after it is deleted */
  const titles = { titleEn: p.titleEn ?? cur.title_en, titleAr: p.titleAr ?? cur.title_ar };
  if (keys.length) await audit(req, me.id, "page.edit", { type: "page", id: params.id }, null, { slug: p.slug ?? cur.slug, ...titles, changed: keys });
  if (status) await audit(req, me.id, "page.status", { type: "page", id: params.id }, null, { slug: p.slug ?? cur.slug, ...titles, from: cur.status, to: status });
  /* the row as the list shows it now, so Diwan can update it in the list at once */
  return answer({ result: "ok", row: await onePage(params.id) });
});

/** Deletes a draft that was never published (one merchants may have read is hidden instead). Answers "ok", "missing",
    "not-allowed". */
export const DELETE = staffRoute("announce", async (req: NextRequest, me, { params }) => {
  if (!idOk(params.id)) return answer({ result: "missing" }, 404);
  const pool = await db();
  const { rows } = await pool.query(
    `DELETE FROM dukkan_pages WHERE id = $1 AND status = 'draft' AND published_at IS NULL RETURNING slug, title_en, title_ar`,
    [params.id],
  );
  if (!rows[0]) {
    const exists = (await pool.query(`SELECT 1 FROM dukkan_pages WHERE id = $1`, [params.id])).rowCount;
    return answer({ result: exists ? "not-allowed" : "missing" }, exists ? 409 : 404);
  }
  await audit(req, me.id, "page.delete", { type: "page", id: params.id }, null, { slug: rows[0].slug, title: rows[0].title_en, titleEn: rows[0].title_en, titleAr: rows[0].title_ar });
  return answer({ result: "ok" });
});
