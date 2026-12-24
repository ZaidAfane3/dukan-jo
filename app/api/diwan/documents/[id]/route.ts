import type { NextRequest } from "next/server";
import { courierPhoneKey } from "@/components/phone";
import { cleanLines } from "@/components/safe";
import { answer, readJson } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { notify } from "@/server/notify";
import { documentId } from "@/server/documents";
import { NEXT_COURIER, ownCourierPhone } from "@/server/courierProof";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { savedValue } from "@/server/store/values";
import { doneAgain } from "@/server/onceKey";
import { STAFF_TEXT } from "@/components/limits";

export const dynamic = "force-dynamic";

/* Approves or rejects a paper: { status: "approved" | "rejected", note }. Rejecting needs a note (the merchant is told
   what to send instead). The merchant's bell gets a documentStatus message; the activity log keeps the change. A
   document its merchant removed can't be checked any more: 409 "removed", and nothing changes. `from` is the status
   the staff member saw on the page: the change only goes through while the document still has it, so when two staff
   check the same document at once one wins and the other gets 409 "reviewed" (no second change, no second email).
   Approving a courier proof keeps the courier it is approved for (approved_phone, server/courierProof.ts): the courier
   it reached Diwan for, or (a proof sent before that was kept) the courier his saved delivery choice has now, or when
   neither has a phone (sent with the phone box empty by a store with no own courier saved) the own courier he saves
   next (NEXT_COURIER), never none. A merchant who changes to another courier later needs a new proof (owner decision
   2026-11-23). `courierPhone` is the phone the card showed ("" when none): the merchant may hand a waiting proof to
   another courier meanwhile (handOverProofs), and approving it then is 409 "courier-changed", and nothing changes. */
export const POST = staffRoute("documents", async (req: NextRequest, me, { params }) => {
  const publicId = documentId(params.id);
  const body = await readJson(req, 4_000);
  const status = body?.status;
  const note = cleanLines(body?.note ?? "", STAFF_TEXT.documentNote);
  const from = body?.from;
  if (!publicId || (status !== "approved" && status !== "rejected")) return answer({ result: "invalid" }, 400);
  if (from !== undefined && from !== "waiting" && from !== "approved" && from !== "rejected") return answer({ result: "invalid" }, 400);
  if (status === "rejected" && !note.trim()) return answer({ result: "note-needed" }, 400);

  const pool = await db();
  const before = await pool.query(`SELECT id, account_id, kind, name, status, note, removed_at, reviewed_by FROM documents WHERE public_id = $1 AND NOT draft`, [publicId]);
  const b = before.rows[0];
  if (!b) return answer({ result: "missing" }, 404);
  if (b.removed_at) return answer({ result: "removed" }, 409);
  const id = String(b.id);
  /* the status the change starts from: the one the page showed, or (no `from` sent) the one just read */
  const seen = from ?? b.status;
  /* his own review sent again (its first answer was lost) is already kept: never "someone else reviewed it" */
  const mine = String(b.reviewed_by ?? "") === String(me.id) && b.status === status && (b.note ?? "") === note;
  if (b.status !== seen && !mine) return answer({ result: "reviewed" }, 409);
  /* the same answer it already has (sent twice: a double click, two tabs) changes nothing and does not tell the
     merchant twice */
  if (b.status === status && (b.note ?? "") === note) return answer({ result: "ok" });
  /* a rejection is shown to the merchant in a pop-up, again even if an earlier one was already seen. The removal and
     the status are checked again here, for a change that lands between the read above and this one. */
  const changed = await inTransaction(async (c) => {
    let approvedPhone: string | null = null;
    if (status === "approved" && b.kind === "courier_proof") {
      /* read under a lock: no hand-over comes between this and the approval */
      approvedPhone = (await c.query(`SELECT partner_phone FROM documents WHERE id = $1 FOR UPDATE`, [id])).rows[0]?.partner_phone || null;
      if (typeof body?.courierPhone === "string" && seen !== "approved" && courierPhoneKey(body.courierPhone) !== courierPhoneKey(approvedPhone)) return "courier-changed";
      approvedPhone ||= ownCourierPhone(await savedValue(c, b.account_id, "seen-setup")) || NEXT_COURIER;
    }
    const { rows } = await c.query(
      `UPDATE documents SET status = $2, note = $3, reviewed_by = $4, rejection_seen = false,
              approved_phone = CASE WHEN $2 = 'approved' THEN $6 ELSE approved_phone END
        WHERE id = $1 AND removed_at IS NULL AND status = $5 RETURNING id`,
      [id, status, seal(note), me.id, seen, seal(approvedPhone)],
    );
    return rows.length > 0;
  });
  if (changed === "courier-changed") return answer({ result: changed }, 409);
  if (!changed) {
    const now = await pool.query(`SELECT removed_at FROM documents WHERE id = $1`, [id]);
    return answer({ result: now.rows[0] && !now.rows[0].removed_at ? "reviewed" : "removed" }, 409);
  }
  await notify(b.account_id, "documentStatus", { name: b.name, status, note });
  await audit(req, me.id, "document.review", { type: "document", id }, note || null, {
    shop: String(b.account_id),
    before: { status: b.status, note: b.note },
    after: { status, note },
  });
  return answer({ result: "ok" });
}, doneAgain);
