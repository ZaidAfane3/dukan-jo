import { answer, currentAccount, readJson } from "@/server/auth";
import { remindAllStoreCarts } from "@/server/storeCarts";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* «ذكّر الكل» on Marketing > Abandoned carts: POST /api/abandoned-carts/remind-all { range: 0|1|2 } emails a reminder to
   every open cart of the signed-in merchant's store in that period that was never reminded and can be now
   (server/storeCarts.ts remindAllStoreCarts: the same path and limits as one cart's reminder). Answers: 200
   { result: "ok", sent, missed, why?, stub? }, 409 "off" (Diwan switched it off), 423 "suspended", 503 "no-sender". */
export const POST = merchantRoute(async (req, me) => {
  /* a store Dukkan suspended sends nothing, like one cart's reminder */
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 1_000);
  const range = Number(body?.range ?? 0);
  const r = await remindAllStoreCarts(me.id, Number.isInteger(range) ? range : 0);
  return answer(r.body, r.status);
});
