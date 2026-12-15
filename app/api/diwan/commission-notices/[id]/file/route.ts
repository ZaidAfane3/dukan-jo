import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { documentId, fileResponse } from "@/server/documents";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** The proof a merchant sent with a commission payment notice (his Wallet), for staff: a picture opens in the browser, a
    PDF downloads (server/documents.ts fileResponse). Opening it is not written to the activity log, like a document. */
export const GET = staffRoute("billing", async (_req, _staff, ctx) => {
  const id = documentId(ctx.params.id);
  if (!id) return answer({ result: "none" }, 404);
  const { rows } = await (await db()).query(`SELECT data, mime, file_name AS name FROM commission_notices WHERE public_id = $1`, [id]);
  return fileResponse(rows[0]);
});
