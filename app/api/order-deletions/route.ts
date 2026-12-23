import type { NextRequest } from "next/server";
import { cleanDeleteReason, deleteReasonOk } from "@/components/orderDeleteRule";
import { cleanLine } from "@/components/safe";
import { accountBusy, answer, currentAccount, guarded, readJson, sameOrigin, signedOut, tooMany, otherAccount } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

/* A deleted order, as Bastah keeps it: the order's number, why it was deleted, who deleted it and when. Never the
   order itself (docs/forms-and-uploads-notes.md, "Deleting an order (decision C8)"). The reason follows the same rule
   as the delete dialog (deleteReasonOk); who deleted it comes from the session, never from the page. One record per
   order: deleted again, it takes the newest reason, who and when. Answers: "ok", "invalid", "none" (signed out). */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "order-deletions", 300, 60)) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  const body = await readJson(req, 4_000);
  const orderId = Number(body?.orderId);
  const reason = cleanDeleteReason(body?.reason);
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || !deleteReasonOk(reason)) return answer({ result: "invalid" }, 400);
  const orderNo = cleanLine(body?.orderNo, 20) || `#${orderId}`;
  await (await db()).query(
    `INSERT INTO order_deletions (account_id, order_id, order_no, reason, deleted_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (account_id, order_id) DO UPDATE
       SET order_no = EXCLUDED.order_no, reason = EXCLUDED.reason, deleted_by = EXCLUDED.deleted_by, deleted_at = now()`,
    [a.id, orderId, plainText(orderNo), seal(reason), seal(a.email)],
  );
  return answer({ result: "ok" });
});

/** The account's own deletions, newest first */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (accountBusy(a.id)) return answer({ result: "slow-down" }, 429);
  const { rows } = await (await db()).query(
    `SELECT order_id, order_no, reason, deleted_by, deleted_at FROM order_deletions WHERE account_id = $1 ORDER BY deleted_at DESC LIMIT 500`,
    [a.id],
  );
  return answer({
    result: "ok",
    deletions: rows.map((r) => ({ orderId: Number(r.order_id), orderNo: r.order_no, reason: r.reason, by: r.deleted_by, deletedAt: r.deleted_at })),
  });
});

/** Takes back the record of a deletion the merchant undid, or of an order he put back from the archive, whenever it was
    deleted (a live order is never listed as deleted in Diwan): DELETE ?orderId=<id>. Only the signed-in account's own
    record. Answers "ok" with how many went (0 when there was none), "invalid", "none" (signed out). */
export const DELETE = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "order-deletions", 300, 60)) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  const orderId = Number(req.nextUrl.searchParams.get("orderId"));
  if (!Number.isSafeInteger(orderId) || orderId <= 0) return answer({ result: "invalid" }, 400);
  const { rowCount } = await (await db()).query(
    `DELETE FROM order_deletions WHERE account_id = $1 AND order_id = $2`,
    [a.id, orderId],
  );
  return answer({ result: "ok", removed: rowCount ?? 0 });
});
