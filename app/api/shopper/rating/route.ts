import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { currentShopper } from "@/server/shoppers";
import { rateOrder } from "@/server/storeRatings";

export const dynamic = "force-dynamic";

/* «قيّم طلبك» / "Rate your order": POST /api/shopper/rating { key, stars, text, show } rates one of the signed-in shopper's
   delivered orders, or rates it again (server/storeRatings.ts rateOrder: the order is found among his own, by his
   mobile's fingerprint). `show`: he allows it on the store's page, with his first name and city only. { key, remove: true }
   deletes his rating; an order no longer delivered takes only `show` for the rating he gave (he can always hide it). 401
   without a session, 404 "none" for an order that is not his, 409 "not-delivered" before it was delivered. */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "shopper-save", 30, 15)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 4_000);
  if (!("body" in read)) return unreadable(read.why);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  const r = await rateOrder(me, read.body);
  return answer({ result: r }, r === "ok" ? 200 : r === "invalid" ? 400 : r === "none" ? 404 : 409);
});
