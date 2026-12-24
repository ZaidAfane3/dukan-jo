import { answer, readJson, startRunning, tooManyFor, readJsonOr, unreadable } from "@/server/auth";
import { openBytes, seal, sealBytes } from "@/server/crypto";
import { db } from "@/server/db";
import { ACCOUNT_BYTES, ACTIVE, BODY_MAX, checkUpload, documentName, documentsRoute, MERCHANT_KINDS, merchantDocument, partnerKind, partnerName, PER_ACCOUNT, PER_PARTNER, REJECTED_SHOWN, type CheckedFile, type MerchantKind } from "@/server/documents";
import { storageFull } from "@/server/media";
import { inTransaction } from "@/server/tickets";
import { courierPhoneKey, HOLD_MINUTES, ownCourierPhone } from "@/server/courierProof";
import { savedMobile } from "@/components/phone";
import { doneAgain } from "@/server/onceKey";
import { savedValue, saveLock } from "@/server/store/values";

export const dynamic = "force-dynamic";

/* The papers a merchant sends Bastah's staff to check: today, proof for their own delivery partner (the setup's shipping
   step and the Delivery page). Each file arrives on its own and lands in Diwan's Documents queue as "waiting". Only the
   signed-in account's own rows are ever read or changed. Refused changes: 423 "suspended" (see
   server/documents.ts documentsRoute), 409 "too-many" or "too-big" (a limit is reached), 400 "invalid" (the file is
   not an image or PDF we accept, or a field is wrong). */

/* seq: this account's first, second... document of its kind (its title: "Proof of delivery #001"), kept from when it
   was sent (schema.ts documents.seq), so removing one never renumbers the others */
const SELECT = `SELECT id, public_id, kind, name, partner, partner_kind, status, note, mime, bytes, data IS NOT NULL AS has_file, created_at,
  rejection_seen, seq, approved_phone FROM documents`;

/** My documents, oldest first (the order they were added): every one still in play (at most what an account can keep,
    though staff turning a rejected one back to approved can add a few) and the latest REJECTED_SHOWN rejected ones,
    since rejections have no limit. The ones I removed stay only as a record for Diwan, never here. */
export const GET = documentsRoute(async (_req, me) => {
  const { rows } = await (await db()).query(
    `${SELECT} WHERE account_id = $1 AND removed_at IS NULL
        AND (status <> 'rejected' OR id IN (SELECT id FROM documents WHERE account_id = $1 AND removed_at IS NULL AND status = 'rejected'
                                             ORDER BY created_at DESC, id DESC LIMIT ${REJECTED_SHOWN}))
      ORDER BY created_at, id LIMIT ${PER_ACCOUNT * 2 + REJECTED_SHOWN}`,
    [me.id],
  );
  return answer({ result: "ok", documents: rows.map(merchantDocument), limits: { perPartner: PER_PARTNER, perAccount: PER_ACCOUNT } });
});

/* What an account keeps in play, of every kind and of the kind $2, and the next number of that kind. The counts are of
   what the merchant still keeps in play: a rejected file never counts (server/documents.ts ACTIVE), so he can send again
   however many times he was rejected. The bytes also count a removed file whose bytes are still stored (the few minutes
   it can be restored in, until purgeRemovedFiles clears data and file_key) unless it was rejected, so removing and
   sending again can't store more than the limit; the next number counts removed and rejected ones too, so it is never
   reused. */
const COUNTS = `SELECT count(*) FILTER (WHERE ${ACTIVE})::int AS all_n,
              count(*) FILTER (WHERE kind = $2 AND ${ACTIVE})::int AS kind_n,
              COALESCE(sum(bytes) FILTER (WHERE status <> 'rejected' AND (removed_at IS NULL OR data IS NOT NULL OR file_key IS NOT NULL)), 0)::bigint AS used,
              COALESCE(max(seq) FILTER (WHERE kind = $2), 0)::int + 1 AS next_seq
         FROM documents WHERE account_id = $1`;
/** The limit a new file of `size` bytes would pass, if any. The merchant has one delivery partner at a time, so the
    account's courier proofs are that partner's proofs. */
const overLimit = (n: Record<string, unknown>, size: number): "too-many" | "too-big" | null =>
  Number(n.kind_n) >= PER_PARTNER || Number(n.all_n) >= PER_ACCOUNT ? "too-many" : Number(n.used) + size > ACCOUNT_BYTES ? "too-big" : null;

/* files of one account on their way at the same moment, at most (the page sends them one after the other): each is held in
   memory whole */
const AT_ONCE = 2;

/* sent again, sameFile below knows it: a kept answer would name a proof he may have removed since (doneAgain) */
/** Sends one file: { kind: "courier_proof", data (base64), type (the browser's type, may be ""), name (the file's name),
    partner (who delivers), partnerKind (0 company, 1 person), partnerPhone (their phone as the page has it) } */
export const POST = documentsRoute(async (req, me) => {
  if (tooManyFor(`document:${me.id}`, 30, 10)) return answer({ result: "too-many-tries" }, 429);
  const done = startRunning(`document:${me.id}`, AT_ONCE);
  if (!done) return answer({ result: "too-many-tries" }, 429);
  try {
    const read = await readJsonOr(req, BODY_MAX);
    return "body" in read ? await sendFile(read.body, me.id) : unreadable(read.why);
  } finally {
    done();
  }
}, doneAgain);

type Tx = Parameters<Parameters<typeof inTransaction>[0]>[0];
/* how recent a proof must be for a full list to still read the file: it may be that one, sent again */
const AGAIN_MINUTES = 15;

/** The proof this same file already is, for the same courier: its answer was lost on the way and the page sends it again,
    or he picked it twice. Told by its bytes, so nothing the page keeps is needed. Waiting (held back or already sent) or
    approved for this courier: that one. Removed in the last minutes (its file still here): that one, brought back, as
    sending it again says he wants it. Rejected: never, he may send the same file for another look. */
async function sameFile(c: Tx, meId: string, kind: MerchantKind, file: CheckedFile, phone: string | null) {
  const key = courierPhoneKey(phone);
  const { rows } = await c.query(
    `SELECT id, status, removed_at, partner_phone, approved_phone, data FROM documents
      WHERE account_id = $1 AND kind = $2 AND mime = $3 AND bytes = $4 AND status <> 'rejected' AND data IS NOT NULL
      ORDER BY (removed_at IS NULL) DESC, id DESC LIMIT ${PER_ACCOUNT}`,
    [meId, kind, file.mime, file.size],
  );
  return rows.find((r) => {
    const its = courierPhoneKey((r.status === "approved" ? r.approved_phone : r.partner_phone) as string | null);
    if (r.status === "approved" ? !its || its !== key : its && key && its !== key) return false;
    return !!openBytes(r.data as Buffer)?.equals(file.bytes);
  });
}

async function sendFile(body: Record<string, unknown>, meId: string) {
  const me = { id: meId };
  const kind = MERCHANT_KINDS.includes(body.kind as MerchantKind) ? (body.kind as MerchantKind) : null;
  if (!kind) return answer({ result: "invalid" }, 400);
  /* a full list is said before the file is read through (counted again below, under the account's lock) */
  const full = overLimit((await (await db()).query(COUNTS, [me.id, kind])).rows[0], 0);
  /* (unless one just came: this may be that same file again, its answer lost) */
  if (full && !(await (await db()).query(`SELECT 1 FROM documents WHERE account_id = $1 AND kind = $2 AND created_at > now() - make_interval(mins => $3) LIMIT 1`, [me.id, kind, AGAIN_MINUTES])).rows.length)
    return answer({ result: full }, 409);
  const file = checkUpload(body.data, body.type);
  if (!file) return answer({ result: "invalid" }, 400);
  const name = documentName(body.name);
  const partner = partnerName(body.partner);
  const pKind = partnerKind(body.partnerKind);
  const saved = await inTransaction(async (c) => {
    /* the account's save lock first (the order a store save takes it in: this lock, then the account row through its
       new keys), then one upload at a time per account, so two sent together can't both slip under a limit. NO KEY
       UPDATE: a save adding a key to store_data only needs to know the account exists, so it never waits on this. */
    if (kind === "courier_proof") await saveLock(c, me.id);
    await c.query(`SELECT id FROM accounts WHERE id = $1 FOR NO KEY UPDATE`, [me.id]);
    /* a proof is held back (draft) only while the merchant can still take it out with the Undo toast: when the toast's
       countdown ends without an undo, his page sends it (./send) and it lands in Diwan's Documents queue as "waiting".
       If his page closes first, it goes on its own once its hold is over (hold_until: HOLD_MINUTES from now, moved on
       by his page while the toast still counts; server/courierProof.ts releaseHeldProofs).
       Owner decision 2026-11-24: "they stay till the undo counter finishes; he didn't undo, then we receive". phone: the courier it is for (server/courierProof.ts): the one on his
       page when it is a Jordan mobile (he may be sending the proof for a new courier he typed and has not saved yet,
       which must not be tied to the saved one), otherwise the saved one when he uses his own courier; a save of his
       choice with another courier moves to it the proofs still waiting that were for the courier saved until then or
       for none (handOverProofs). Read under the account's save lock, so a
       save running now either finished before this read or sets the phone of this row after it. */
    let phone: string | null = null;
    if (kind === "courier_proof") {
      const saved = ownCourierPhone(await savedValue(c, me.id, "seen-setup"));
      phone = savedMobile(typeof body.partnerPhone === "string" ? body.partnerPhone : "") || saved;
    }
    const n = (await c.query(COUNTS, [me.id, kind])).rows[0];
    const same = await sameFile(c, me.id, kind, file, phone);
    if (same) {
      /* brought back, it takes a place again (its bytes were still counted) */
      const over = same.removed_at ? overLimit(n, 0) : null;
      if (over) return over;
      /* still held back: its Undo time starts again with this upload. The partner follows, as in PUT below. */
      const { rows } = await c.query(
        `UPDATE documents SET removed_at = NULL,
                created_at = CASE WHEN draft THEN now() ELSE created_at END,
                hold_until = CASE WHEN draft THEN now() + make_interval(mins => $2) ELSE hold_until END,
                partner = CASE WHEN status = 'waiting' THEN $3 ELSE partner END,
                partner_kind = CASE WHEN status = 'waiting' THEN $4 ELSE partner_kind END,
                partner_phone = CASE WHEN status = 'waiting' THEN COALESCE($5, partner_phone) ELSE partner_phone END
          WHERE id = $1
          RETURNING public_id, rejection_seen, seq, kind, name, partner, partner_kind, status, note, mime, bytes, data IS NOT NULL AS has_file, created_at, approved_phone, NOT draft AS sent`,
        [same.id, HOLD_MINUTES, seal(partner), pKind, phone ? seal(phone) : null],
      );
      return rows[0] as Record<string, unknown>;
    }
    const over = overLimit(n, file.size);
    if (over) return over;
    /* the platform's own ceiling, shared by every account's files (server/media.ts storageFull) */
    if (await storageFull(c, file.size)) return "storage-full" as const;
    const ins = await c.query(
      `INSERT INTO documents (account_id, kind, name, partner, partner_kind, data, mime, bytes, status, seq, partner_phone, draft, hold_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'waiting', $9, $10, true, now() + make_interval(mins => $11))
       RETURNING id, public_id, rejection_seen, seq, kind, name, partner, partner_kind, status, note, mime, bytes, true AS has_file, created_at`,
      [me.id, kind, seal(name), seal(partner), pKind, sealBytes(file.bytes), file.mime, file.size, n.next_seq, seal(phone), HOLD_MINUTES],
    );
    return ins.rows[0] as Record<string, unknown>;
  });
  if (saved === "too-many" || saved === "too-big") return answer({ result: saved }, 409);
  if (saved === "storage-full") return answer({ result: saved }, 503);
  /* the row came back from a transaction client, whose answers are opened like the pool's (server/db.ts) */
  /* sent: it already went to Bastah before this upload, so the page offers no Undo for it */
  return answer({ result: "ok", document: merchantDocument(saved), ...(saved.sent ? { sent: true } : {}) });
}

/** The partner was renamed or changed: { partner, partnerKind }. Only the proofs still waiting for a check follow it; a
    proof staff already approved or rejected keeps the partner it was checked for. */
export const PUT = documentsRoute(async (req, me) => {
  const body = await readJson(req, 2_000);
  if (!body) return answer({ result: "invalid" }, 400);
  const partner = partnerName(body.partner);
  const pKind = partnerKind(body.partnerKind);
  await (await db()).query(
    `UPDATE documents SET partner = $2, partner_kind = $3 WHERE account_id = $1 AND kind = 'courier_proof' AND status = 'waiting' AND removed_at IS NULL`,
    [me.id, seal(partner), pKind],
  );
  return answer({ result: "ok" });
});
