import type { NextRequest } from "next/server";
import { cleanLines } from "@/components/safe";
import { answer, readJson } from "@/server/auth";
import { seal } from "@/server/crypto";
import { notify } from "@/server/notify";
import { documentId } from "@/server/documents";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* Approves or rejects a paper: { status: "approved" | "rejected", note }. Rejecting needs a note (the merchant is told
   what to send instead). The merchant's bell gets a documentStatus message; the activity log keeps the change. */
export const POST = staffRoute("documents", async (req: NextRequest, me, { params }) => {
  const publicId = documentId(params.id);
  const body = await readJson(req, 4_000);
  const status = body?.status;
  const note = cleanLines(body?.note ?? "", 500);
  if (!publicId || (status !== "approved" && status !== "rejected")) return answer({ result: "invalid" }, 400);
  if (status === "rejected" && !note.trim()) return answer({ result: "note-needed" }, 400);

  /* one review at a time per document: the same answer sent twice (a double click, two tabs) changes nothing and does
     not tell the merchant twice */
  const out = await inTransaction(async (c) => {
    const before = await c.query(`SELECT id, account_id, name, status, note FROM documents WHERE public_id = $1 FOR UPDATE`, [publicId]);
    const b = before.rows[0];
    if (!b || (b.status === status && (b.note ?? "") === note)) return b ? { b, same: true } : null;
    /* a rejection is shown to the merchant in a pop-up, again even if an earlier one was already seen */
    await c.query(`UPDATE documents SET status = $2, note = $3, reviewed_by = $4, rejection_seen = false WHERE id = $1`, [b.id, status, seal(note), me.id]);
    await notify(b.account_id, "documentStatus", { name: b.name, status, note }, c);
    return { b, same: false };
  });
  if (!out) return answer({ result: "missing" }, 404);
  if (out.same) return answer({ result: "ok" });
  const b = out.b;
  const id = String(b.id);
  await audit(req, me.id, "document.review", { type: "document", id }, note || null, {
    shop: String(b.account_id),
    before: { status: b.status, note: b.note },
    after: { status, note },
  });
  return answer({ result: "ok" });
});
