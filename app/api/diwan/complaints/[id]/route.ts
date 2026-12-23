import type { NextRequest } from "next/server";
import { cleanLines } from "@/components/safe";
import { answer, readJson } from "@/server/auth";
import { seal } from "@/server/crypto";
import { changedMeanwhile, sameValue } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

/* Works on one store report: { status: "new" | "checking" | "closed", notes }. The notes are staff's own (the
   reporter and the shop never see them). Whoever changes it becomes the one handling it. Suspending the store is done
   on the shop's page. The activity log keeps what it was and what it became.
   `was` { status, notes }: what the form was filled from; 409 "changed" with the ones saved now (`now`) when another staff
   member changed them since, and nothing is saved. */
export const PATCH = staffRoute("complaints", async (req: NextRequest, me, { params }) => {
  const id = params.id ?? "";
  const body = await readJson(req, 20_000);
  const status = body?.status;
  const notes = cleanLines(body?.notes ?? "", STAFF_TEXT.complaintNotes);
  if (!/^\d{1,18}$/.test(id) || (status !== "new" && status !== "checking" && status !== "closed")) return answer({ result: "invalid" }, 400);

  const after = { status, notes };
  const out = await inTransaction(async (c) => {
    const { rows } = await c.query(`SELECT account_id, status, notes FROM store_reports WHERE id = $1 FOR UPDATE`, [id]);
    if (!rows[0]) return null;
    const now = { status: rows[0].status, notes: rows[0].notes };
    if (changedMeanwhile(body!.was, now)) return { b: rows[0], now, saved: false };
    await c.query(`UPDATE store_reports SET status = $2, notes = $3, handled_by = $4, updated_at = now() WHERE id = $1`, [id, status, seal(notes), me.id]);
    return { b: rows[0], now, saved: true };
  });
  if (!out) return answer({ result: "missing" }, 404);
  const { b, now } = out;
  /* the same save sent again after a lost answer is already there: ok */
  if (!out.saved) return sameValue(after, now) ? answer({ result: "ok", now }) : answer({ result: "changed", now }, 409);
  await audit(req, me.id, "complaint.update", { type: "store_report", id }, null, {
    shop: String(b.account_id),
    before: now,
    after,
  });
  return answer({ result: "ok", now: after });
});
