import type { NextRequest } from "next/server";
import { answer } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { notify } from "@/server/notify";
import { body, notFound, reasonOf, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

/* Suspends a shop ({ action: "suspend", reason }) or brings it back ({ action: "reactivate", reason? }). Suspending
   signs the merchant out everywhere, refuses their sign-in and their saves. The merchant is told the reason: at sign-in
   (after the right password) and in any tab they had open. So their own sessions are kept, though they count as
   signed out (server/auth.ts sessionRow), only to tell that tab why; ones still waiting for a 2-step code are
   deleted at once. Reactivating deletes every session, so nothing from before comes back to life and
   the merchant signs in again. The merchant gets a message in their bell either way. Both need the staff member's own
   password with them ({ myPassword }, server/staffConfirm.ts passwordAgain). */
export const POST = staffRoute("shops.status", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const action = b?.action;
  const pool = await db();
  if (action !== "suspend" && action !== "reactivate") return answer({ result: "invalid" }, 400);
  if (action === "suspend" && !reasonOf(b?.reason)) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, `shop.${action}`);
  if (refused) return refused;
  if (action === "suspend") {
    const reason = reasonOf(b?.reason)!;
    const { rowCount } = await pool.query(
      `UPDATE shops SET status = 'suspended', suspend_reason = $2, suspended_at = now(), updated_at = now() WHERE account_id = $1 AND status <> 'suspended'`,
      /* staff-written text about the merchant: stored encrypted, like the other reasons (server/encryptData.ts) */
      [id, seal(reason)],
    );
    if (!rowCount) return answer({ result: "already" }, 409);
    await pool.query(`DELETE FROM sessions WHERE account_id = $1 AND pending_totp`, [id]);
    await audit(req, staff.id, "shop.suspend", { type: "shop", id }, reason, { store: await shopNameOf(id) });
    await notify(id, "shopSuspended", { reason });
    return answer({ result: "ok" });
  }
  if (action === "reactivate") {
    const reason = reasonOf(b?.reason, 0) ?? "";
    /* the sessions kept while suspended (to tell open tabs why) end in the same transaction as the store opens again, so
       none of them is ever valid on an active store, and a failure leaves the store suspended to try again */
    const c = await pool.connect();
    let rowCount = 0;
    try {
      await c.query("BEGIN");
      await c.query(`DELETE FROM sessions WHERE account_id = $1`, [id]);
      rowCount = (await c.query(
        `UPDATE shops SET status = 'active', suspend_reason = NULL, suspended_at = NULL, updated_at = now() WHERE account_id = $1 AND status = 'suspended'`,
        [id],
      )).rowCount ?? 0;
      await c.query(rowCount ? "COMMIT" : "ROLLBACK");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    if (!rowCount) return answer({ result: "already" }, 409);
    await audit(req, staff.id, "shop.reactivate", { type: "shop", id }, reason || null, { store: await shopNameOf(id) });
    await notify(id, "shopReactivated", {});
    return answer({ result: "ok" });
  }
  return answer({ result: "invalid" }, 400);
  /* suspended (or brought back) by somebody else since: done now, never the old "ok" */
}, async (_kept, _staff, { id }, req) => {
  const { rows } = await (await db()).query(`SELECT status = 'suspended' AS off FROM shops WHERE account_id = $1`, [id]);
  return rows[0]?.off === ((await body(req.clone() as NextRequest))?.action === "suspend");
});
