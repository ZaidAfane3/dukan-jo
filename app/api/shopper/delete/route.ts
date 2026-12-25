import type { NextRequest } from "next/server";
import { onceByKey } from "@/server/onceKey";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { currentShopper, deleteShopper, endShopperSession, otherShopper } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* «حذف الحساب»: POST /api/shopper/delete { confirm: "delete", account } deletes the signed-in shopper's account (server/shoppers.ts
   deleteShopper: his details, sessions and codes go; his orders stay with the stores, no longer linked to him) and
   signs this browser out. The page asks first; `confirm` makes sure a stray request can't do it, and `account` (the page's
   tag) must be the shopper signed in now, else 409 "other-account" and nothing is deleted. 401 without a session. */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "shopper-save", 30, 15)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 200);
  if (!("body" in read)) return unreadable(read.why);
  if (read.body.confirm !== "delete") return answer({ result: "invalid" }, 400);
  const { account } = read.body;
  /* (sent again after a lost answer it is still done: the account it was signed in to is gone) */
  return onceByKey("visitor", req, async () => {
    const me = await currentShopper(req);
    if (!me) return answer({ result: "signed-out" }, 401);
    if (otherShopper(me, account, true)) return answer({ result: "other-account" }, 409);
    await deleteShopper(me);
    const res = answer({ result: "ok" });
    await endShopperSession(res, req);
    return res;
  });
});
