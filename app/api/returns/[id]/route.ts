import { answer, currentAccount, readJson } from "@/server/auth";
import { answerReturn, receiveReturn, refundReturn, type StepResult } from "@/server/returns";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* One step of a request of his: POST /api/returns/<id>
   { step: "accept" } | { step: "refuse", reason } | { step: "receive", stock: [true, false...] } | { step: "refund", amount, pay }.
   Answers "ok" with the request as it is now (`notBack`: pieces that could not go back to the stock; `full`: the order's
   last piece came back, so it is refunded); 409 "changed" (done already, in another tab or by another press), "unpaid" (a
   card or CliQ order not marked paid), "not-delivered", "amount" (more than the order can still give back). */
export const POST = merchantRoute(async (req, me, ctx) => {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 20_000);
  const id = String(ctx.params.id ?? "");
  let r: StepResult = { result: "invalid" };
  if (body?.step === "accept") r = await answerReturn(me.id, id, true);
  else if (body?.step === "refuse") r = await answerReturn(me.id, id, false, body.reason);
  else if (body?.step === "receive") r = await receiveReturn(me.id, id, body.stock);
  else if (body?.step === "refund") r = await refundReturn(me.id, id, body);
  return answer(r, r.result === "ok" ? 200 : r.result === "invalid" ? 400 : r.result === "none" ? 404 : r.result === "off" ? 403 : 409);
});
