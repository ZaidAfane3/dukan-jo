import { answer, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { seal, sealBytes } from "@/server/crypto";
import { BODY_MAX, checkUpload, documentName, documentsRoute } from "@/server/documents";
import { storageFull } from "@/server/media";
import { commissionSummary } from "@/server/commission";
import { inTransaction } from "@/server/tickets";

export const dynamic = "force-dynamic";

/** The most a merchant may write in his note */
const NOTE_MAX = 500;
const KEY = /^[A-Za-z0-9_-]{8,64}$/;

/* "I've paid — send the receipt" on the Wallet's pay window: { data (base64), type, name, note?, key } — the proof of
   the transfer (an image or a PDF, required; checked and stripped like a document's file, server/documents.ts
   checkUpload) and an optional note. It lands in Diwan (the store's page, and Payments) as a notice waiting to be
   confirmed; the Wallet says "Awaiting confirmation" until staff confirm it (a payment toward the commission is marked
   received) or reject it (with a reason he reads). One waiting notice per store at a time; the same key twice (a resend
   after a lost answer) is the same notice. Refused: 409 "waiting" (one is waiting already), 409 "nothing-due",
   400 "invalid" (no file, or not one we accept), 423 "suspended" (documentsRoute). */
export const POST = documentsRoute(async (req, me) => {
  if (tooManyFor(`commission-notice:${me.id}`, 10, 10)) return answer({ result: "too-many-tries" }, 429);
  const read = await readJsonOr(req, BODY_MAX);
  if (!("body" in read)) return unreadable(read.why);
  const b = read.body;
  const file = checkUpload(b.data, b.type);
  if (!file) return answer({ result: "invalid", fields: ["file"] }, 400);
  if (b.note !== undefined && typeof b.note !== "string") return answer({ result: "invalid", fields: ["note"] }, 400);
  const note = typeof b.note === "string" ? b.note.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim() : "";
  if (note.length > NOTE_MAX) return answer({ result: "invalid", fields: ["note"] }, 400);
  const key = typeof b.key === "string" && KEY.test(b.key) ? b.key : null;
  const name = documentName(b.name);
  const done = await inTransaction(async (c) => {
    /* one notice at a time per store, so two sent together can't both pass the checks below */
    await c.query(`SELECT pg_advisory_xact_lock(71005, ($1::bigint % 2147483647)::int)`, [me.id]);
    if (key) {
      const same = await c.query(`SELECT public_id, created_at FROM commission_notices WHERE account_id = $1 AND request_key = $2`, [me.id, key]);
      if (same.rows[0]) return { ok: true as const, at: new Date(same.rows[0].created_at).getTime() };
    }
    const waiting = await c.query(`SELECT 1 FROM commission_notices WHERE account_id = $1 AND status = 'waiting'`, [me.id]);
    if (waiting.rows.length) return "waiting" as const;
    const now = await commissionSummary(me.id, c);
    if (now.due <= 0) return "nothing-due" as const;
    if (await storageFull(c, file.size)) return "storage-full" as const;
    const ins = await c.query(
      `INSERT INTO commission_notices (account_id, amount, note, file_name, data, mime, bytes, request_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING created_at`,
      [me.id, now.due.toFixed(3), note ? seal(note) : "", seal(name), sealBytes(file.bytes), file.mime, file.size, key],
    );
    return { ok: true as const, at: new Date(ins.rows[0].created_at).getTime() };
  });
  if (done === "waiting" || done === "nothing-due") return answer({ result: done }, 409);
  if (done === "storage-full") return answer({ result: done }, 503);
  return answer({ result: "ok", notice: { status: "waiting", at: done.at } });
});
