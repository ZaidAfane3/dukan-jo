import { emailOrderCustomer, mailRequest } from "@/server/customerMail";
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
export const POST = merchantRoute((req, me, ctx) => mailRequest(req, me, ctx.params.id, { subject: true, via: "order", send: emailOrderCustomer }));
