import { answer, currentAccount, readJson } from "@/server/auth";
import { remindAllState, remindAllStoreCarts } from "@/server/storeCarts";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* «ذكّر الكل» on Marketing > Abandoned carts, for the signed-in merchant's own store (server/storeCarts.ts
   remindAllStoreCarts: the same path and limits as one cart's reminder, paced, in the background).
     POST { range: 0|1|2 }  emails a reminder to every open cart of his store in that period that was never reminded and
                            can be now. Answers at once: 200 { result: "started" | "running" (one was already going: no
                            second one), run }, 409 "off" (Diwan switched it off), 423 "suspended", 503 "no-sender".
     GET                    how his last one is going: 200 { result: "ok", run, tell? }. tell: it has ended and this is
                            the first look since (remindAllState: only one page says how it ended, once, even on a
                            later visit).
   run: { id? (none: no run since the server started), running, queued (the carts it took), sent, missed, why?, stub? }. */
export const POST = merchantRoute(async (req, me) => {
  /* a store Dukkan suspended sends nothing, like one cart's reminder */
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  const body = await readJson(req, 1_000);
  const range = Number(body?.range ?? 0);
  const r = await remindAllStoreCarts(me.id, Number.isInteger(range) ? range : 0);
  return answer(r.body, r.status);
});

export const GET = merchantRoute(async (_req, me) => {
  const { run, tell } = remindAllState(me.id);
  return answer({ result: "ok", run, ...(tell ? { tell: true } : {}) });
});
