import { answer, currentAccount, otherAccount, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { emailOrderCustomer, readCustomerMail } from "@/server/customerMail";
import { logMerchant } from "@/server/merchantLog";
import { onceByKey } from "@/server/onceKey";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* «راسل العميل» / "Message customer" on an order (owner, 19 Dec 2026): POST /api/orders/<id>/email { subject, message, key }.
   Bastah's server sends the merchant's words to the email the customer gave at checkout, from Bastah's address under
   the store's name (server/customerMail.ts); the address never reaches the browser. Only an order of his own store (any
   other id answers 404, as one that does not exist); from Bastah's own pages only (merchantRoute), for the account the
   page is open for (otherAccount). A few a minute per account; the store's daily number is server/customerMail.ts's.
   Answers: 200 "ok", 400 "invalid" (fields), 404 "none", 409 "no-email" (the order has no email) / "other-account",
   413 "too-big", 423 "suspended", 429 "slow-down" / "daily-limit", 503 "no-sender" (email not set up) / "failed" (refused, nothing sent) / "unsure" (may have been sent: send
   again with the same key). */
export const POST = merchantRoute(async (req, me, ctx) => {
  if (otherAccount(req, me)) return answer({ result: "other-account" }, 409);
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  if (tooManyFor(`customer-mail:${me.id}`, 10, 10)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 12_000);
  if (!("body" in read)) return unreadable(read.why);
  const words = readCustomerMail(read.body, { subject: true });
  if ("fields" in words) return answer({ result: "invalid", fields: words.fields }, 400);
  /* `key`: the page's key for this message: a repeat (Send pressed again after an answer that got lost) gets the first
     answer and sends nothing more (server/onceKey.ts; Resend keeps the same key too: server/customerMail.ts) */
  const id = String(ctx.params.id ?? "");
  return onceByKey(`customer-mail:order:${me.id}:${id}`, read.body.key, async () => {
    const r = await emailOrderCustomer(me.id, id, words, read.body.key);
    if (r.status === 200) logMerchant(me.id, "customer.emailed", { via: "order" });
    return answer(r.body, r.status);
  });
});
