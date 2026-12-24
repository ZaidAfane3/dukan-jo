import type { NextRequest } from "next/server";
import { cleanLine } from "@/components/safe";
import { answer, readJson } from "@/server/auth";
import { db } from "@/server/db";
import { changedMeanwhile, sameValue } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { NEXT, type ItemStatus } from "@/components/diwan/marketSteps";
import { cleanItemFields } from "../../shape";
import { plainParams } from "@/server/crypto";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

/* the fields the page sends as `was`, kept from any other change until the transaction ends */
const FIELDS = `SELECT name, description, price::float AS price, version, developer_id::text AS "developerId" FROM marketplace_items WHERE id = $1 FOR UPDATE`;

/* Changes an item, one of two ways:
     { status, note }                                         moves it to its next step (only the steps NEXT allows), with the reviewer's note
     { name, description, price, version, developerId }       edits what it is
   `from` (a step: the one the page showed) and `was` (an edit: the fields the form was filled from; approving or putting
   live: the fields the page showed) refuse a change made over another staff member's.
   Answers: "ok", "invalid", "step" (that step can't follow this one, or it is no longer at `from`), "changed" (409, with the
   fields saved now), "missing". */
export const PATCH = staffRoute("marketplace", async (req: NextRequest, me, { params }) => {
  const id = /^\d{1,18}$/.test(params.id ?? "") ? params.id : null;
  const body = await readJson(req, 12_000);
  if (!id || !body) return answer({ result: "invalid" }, 400);
  const pool = await db();
  const cur = await pool.query(
    `SELECT status, name FROM marketplace_items WHERE id = $1`,
    [id],
  );
  const was = cur.rows[0];
  if (!was) return answer({ result: "missing" }, 404);

  if (typeof body.status === "string") {
    const to = body.status as ItemStatus;
    if (body.from !== undefined && body.from !== was.status) return answer({ result: "step" }, 409);
    if (!(NEXT[was.status as ItemStatus] ?? []).includes(to)) return answer({ result: "step" }, 409);
    const note = cleanLine(body.note ?? "", STAFF_TEXT.itemText);
    const out = await inTransaction(async (c) => {
      const now = (await c.query(FIELDS, [id])).rows[0];
      if (now && (to === "approved" || to === "live") && changedMeanwhile(body.was, now)) return { now };
      /* only moves on when nobody moved it meanwhile */
      const { rows } = await c.query(
        `UPDATE marketplace_items SET status = $2, note = $3, reviewed_by = $4, updated_at = now() WHERE id = $1 AND status = $5 RETURNING id`,
        plainParams([id, to, note, me.id, was.status]),
      );
      return { moved: rows.length > 0 };
    });
    if (out.now) return answer({ result: "changed", now: out.now }, 409);
    if (!out.moved) return answer({ result: "step" }, 409);
    await audit(req, me.id, "marketplace.item_status", { type: "marketplace_item", id }, note || null, { name: was.name, before: was.status, after: to });
    return answer({ result: "ok" });
  }

  const f = cleanItemFields(body);
  if (!f) return answer({ result: "invalid" }, 400);
  if (f.developerId && !(await pool.query(`SELECT 1 FROM developers WHERE id = $1`, [f.developerId])).rowCount) return answer({ result: "invalid" }, 400);
  const out = await inTransaction(async (c) => {
    const { rows } = await c.query(FIELDS, [id]);
    if (!rows[0]) return null;
    if (changedMeanwhile(body.was, rows[0])) return { now: rows[0], saved: false };
    await c.query(
      `UPDATE marketplace_items SET name = $2, description = $3, price = $4, version = $5, developer_id = $6, updated_at = now() WHERE id = $1`,
      plainParams([id, f.name, f.description, f.price, f.version, f.developerId]),
    );
    return { now: rows[0], saved: true };
  });
  if (!out) return answer({ result: "missing" }, 404);
  /* the same save sent again after a lost answer is already there: ok */
  if (!out.saved) return sameValue(f, out.now) ? answer({ result: "ok" }) : answer({ result: "changed", now: out.now }, 409);
  await audit(req, me.id, "marketplace.item_change", { type: "marketplace_item", id }, null, { before: out.now, after: f });
  return answer({ result: "ok" });
});
