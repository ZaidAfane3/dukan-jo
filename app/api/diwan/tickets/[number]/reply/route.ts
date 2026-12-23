import { answer, readJson } from "@/server/auth";
import { notify } from "@/server/notify";
import { audit, staffRoute } from "@/server/staff";
import { YIELD_CLOSE_REQUEST } from "@/server/closeRequest";
import { ticketChanged } from "@/server/ticketEvents";
import { addMessage, checkPictures, inTransaction, ticketNumber } from "@/server/tickets";
import { cleanLines, visibleLength } from "@/components/safe";
import { onceByKey } from "@/server/onceKey";

export const dynamic = "force-dynamic";

/** Staff write on a ticket: { body, internal, pictures[], requestKey }, once per requestKey (server/onceKey.ts: a double
    Enter, a retry after a lost answer). A reply to the merchant then waits for him (waiting_merchant)
    and goes to his bell (an old account-closing request opened so while a newer one is open becomes an ordinary ticket:
    server/closeRequest.ts); an internal note is for staff only and changes nothing for him. */
export const POST = staffRoute("tickets", async (req, staff, ctx) => {
  const number = ticketNumber(ctx.params.number);
  const body = await readJson(req, 11_000_000);
  if (!number || !body) return answer({ result: "bad" }, 400);
  const text = cleanLines(body.body, 5000);
  const internal = body.internal === true;
  const pictures = checkPictures(body.pictures);
  if (!pictures) return answer({ result: "bad", field: "pictures" }, 400);
  if (visibleLength(text) < 1 && !pictures.length) return answer({ result: "bad", field: "body" }, 400);
  return onceByKey(`ticket-reply:${staff.id}:${number}`, body.requestKey, async () => {
    const t = await inTransaction(async (c) => {
      const { rows } = await c.query(
        internal
          ? `UPDATE tickets SET updated_at = now() WHERE number = $1 RETURNING id, account_id, subject`
          : `UPDATE tickets SET status = 'waiting_merchant', ${YIELD_CLOSE_REQUEST}, updated_at = now() WHERE number = $1 RETURNING id, account_id, subject`,
        [number],
      );
      if (!rows[0]) return null;
      await addMessage(c, String(rows[0].id), { author: "staff", staffId: staff.id, internal, body: text, pictures });
      return rows[0];
    });
    if (!t) return answer({ result: "none" }, 404);
    await audit(req, staff.id, internal ? "ticket.note" : "ticket.reply", { type: "ticket", id: number }, null, { account: String(t.account_id), pictures: pictures.length });
    if (!internal) await notify(t.account_id, "ticketReplied", { number, subject: t.subject });
    /* saved (and in his bell): the open conversations show it at once, the merchant's only for a reply (server/ticketEvents.ts) */
    await ticketChanged(number, t.account_id, internal ? "note" : "staff");
    return answer({ result: "ok" });
  });
});
