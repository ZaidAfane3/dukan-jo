import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { currentShopper, otherShopper, setShopperPromo } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* «الرسائل الترويجية»: POST /api/shopper/promo { on, account } turns the stores' promotional messages to the signed-in shopper on or
   off (server/shoppers.ts setShopperPromo; the stores' campaigns read it: server/campaigns.ts). 401 without a session,
   409 "other-account" when `account` (the page's tag) is not the shopper signed in now. */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "shopper-save", 30, 15)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 200);
  if (!("body" in read)) return unreadable(read.why);
  if (typeof read.body.on !== "boolean") return answer({ result: "invalid" }, 400);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  if (otherShopper(me, read.body.account)) return answer({ result: "other-account" }, 409);
  await setShopperPromo(me, read.body.on);
  return answer({ result: "ok", promo: read.body.on });
});
