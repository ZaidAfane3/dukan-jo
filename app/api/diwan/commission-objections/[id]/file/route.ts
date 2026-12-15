import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { documentId, fileResponse } from "@/server/documents";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** The proof a merchant attached to his objection to the commission, for staff: a picture opens in the browser, a PDF
    downloads (server/documents.ts fileResponse), like a payment notice's proof */
export const GET = staffRoute("billing", async (_req, _staff, ctx) => {
  const id = documentId(ctx.params.id);
  if (!id) return answer({ result: "none" }, 404);
  const { rows } = await (await db()).query(`SELECT data, mime, file_name AS name FROM commission_objections WHERE public_id = $1 AND data IS NOT NULL`, [id]);
  return fileResponse(rows[0]);
});
