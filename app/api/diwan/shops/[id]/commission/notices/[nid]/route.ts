import { answer } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { documentId } from "@/server/documents";
import { emailNotice, notify } from "@/server/notify";
import { body, dayOf, jodOf, notFound, reasonOf, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

const METHODS = ["cliq", "bank"];

/* A merchant's commission payment notice (his Wallet's "I've paid — send the receipt"), answered on the store's Diwan page:
   { action: "confirm", amount?, method ("cliq" | "bank"), paidOn?, reference?, myPassword }: the payment is marked
   received toward Bastah's commission (payments.purpose 'commission', linked to the notice both ways), so what the store
   owes on its Wallet goes down by it; the amount is the notice's unless staff write what really arrived.
   { action: "reject", reason, myPassword }: not confirmed, with a reason the merchant reads on his Wallet and in his bell.
   Only a notice still waiting; one answered already is 409 "answered".
   Either way the merchant gets a bell notice and an email (always, no switch: owner decision 2026-12-14). The email goes
   only after the COMMIT and is never waited for, so a failed email can't undo or stop the staff's answer. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  const nid = documentId(ctx.params.nid);
  if (!id || !nid) return notFound();
  const b = await body(req);
  const action = b?.action === "confirm" || b?.action === "reject" ? b.action : null;
  if (!action) return answer({ result: "invalid" }, 400);
  const todayJo = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Amman" }).format(new Date());
  let confirm: { amount: string | null; method: string; paidOn: string; reference: string } | null = null;
  let reason: string | null = null;
  if (action === "confirm") {
    const amount = b?.amount === undefined || b?.amount === "" ? null : jodOf(b.amount);
    const method = typeof b?.method === "string" && METHODS.includes(b.method) ? b.method : null;
    const paidOn = b?.paidOn === undefined || b?.paidOn === "" ? todayJo : dayOf(b.paidOn);
    if ((b?.amount !== undefined && b?.amount !== "" && (!amount || !(Number(amount) > 0))) || !method || !paidOn || paidOn > todayJo)
      return answer({ result: "invalid" }, 400);
    confirm = { amount, method, paidOn, reference: textOf(b?.reference, 100) };
  } else {
    reason = reasonOf(b?.reason);
    if (!reason) return answer({ result: "invalid", fields: ["reason"] }, 400);
  }
  const refused = await passwordAgain(req, staff, b?.myPassword, action === "confirm" ? "shop.commission_confirm" : "shop.commission_reject");
  if (refused) return refused;

  /* the merchant's email, sent once the answer is really kept */
  let email: (() => void) | null = null;
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    const { rows } = await c.query(`SELECT id, amount, status FROM commission_notices WHERE public_id = $1 AND account_id = $2 FOR UPDATE`, [nid, id]);
    const n = rows[0] as { id: string; amount: string; status: string } | undefined;
    if (!n) {
      await c.query("ROLLBACK");
      return notFound();
    }
    if (n.status !== "waiting") {
      await c.query("ROLLBACK");
      return answer({ result: "answered", status: n.status }, 409);
    }
    const store = await shopNameOf(id, c);
    if (confirm) {
      const amount = confirm.amount ?? String(n.amount);
      const pay = await c.query(
        `INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, purpose, notice_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'commission', $8) RETURNING id`,
        [id, amount, confirm.method, plainText(confirm.reference), confirm.paidOn, staff.id, seal(""), n.id],
      );
      await c.query(`UPDATE commission_notices SET status = 'confirmed', payment_id = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`, [n.id, pay.rows[0].id, staff.id]);
      await audit(req, staff.id, "shop.commission_confirm", { type: "shop", id }, null, { payment: String(pay.rows[0].id), amount, method: confirm.method, store }, c);
      await notify(id, "commissionConfirmed", { amount }, c);
      email = () => emailNotice(id, "commissionConfirmed", { amount });
    } else {
      await c.query(`UPDATE commission_notices SET status = 'rejected', reason = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`, [n.id, seal(reason as string), staff.id]);
      await audit(req, staff.id, "shop.commission_reject", { type: "shop", id }, reason, { amount: String(n.amount), store }, c);
      await notify(id, "commissionRejected", { reason: reason as string }, c);
      email = () => emailNotice(id, "commissionRejected", { reason: reason as string });
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  email?.();
  return answer({ result: "ok" });
});
