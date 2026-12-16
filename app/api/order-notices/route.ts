import { answer, currentAccount, otherAccount, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { orderNoticesOf, saveOrderNotice } from "@/server/orderNotices";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's order emails to his customers (Marketing > Customer notifications,
   components/CustomerEmails.tsx; server/orderNotices.ts). Only his own store's: the account comes from his session.
     GET /api/order-notices  -> { notices: [{ step, on, text: { ar: { subject, body }, en: {...} } }] }, only the steps
                                Bastah's team has on in Diwan ("" in a box: the starting words)
     PUT /api/order-notices { step, on?, text? } switches one step and/or saves his words (plain text, cleaned; an empty
                                box brings back the starting words) -> { notice }
   Answers 400 "invalid", 400 "long" with { long: [{ lang, field }] } (over components/orderNoticeRules.ts NOTICE_MAX:
   refused, never cut), 403 "off" (Diwan has this step off), 409 "other-account" (the page was signed in as another
   account), 423 "suspended", 413 "too-big", 429 "slow-down". */
const MAX_BODY = 16_000;

export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", notices: await orderNoticesOf(me.id) }));

export const PUT = merchantRoute(async (req, me) => {
  if (otherAccount(req, me)) return answer({ result: "other-account" }, 409);
  /* a store Bastah suspended changes nothing, like its other saves */
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  /* each switch flip and each Save is one call: room for a merchant trying things */
  if (tooManyFor(`order-notices:${me.id}`, 60, 10)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const r = await saveOrderNotice(me.id, read.body);
  return answer(r.body, r.status);
});
