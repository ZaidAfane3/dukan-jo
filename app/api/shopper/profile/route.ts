import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, unreadable } from "@/server/auth";
import { currentShopper, otherShopper, saveShopperProfile, shopperProfile, shopperTag } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* «حسابي»: GET /api/shopper/profile gives the signed-in shopper's details; POST saves his first and last name, email,
   birthday and gender (server/shoppers.ts saveShopperProfile checks each; his mobile is his sign-in and never changes
   here). GET answers `account`, the tag of the account it shows; POST sends it back, and 409 "other-account" saves
   nothing when another shopper is signed in by then. 401 "signed-out" without a session; POST: 400 "invalid" with the
   refused fields, 403, 413, 429. */

export const GET = guarded(async (req: NextRequest) => {
  if (tooMany(req, "shopper-read", 240, 15)) return answer({ result: "slow-down" }, 429);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  const profile = await shopperProfile(me.id);
  return profile ? answer({ result: "ok", account: shopperTag(me.id), profile }) : answer({ result: "signed-out" }, 401);
});

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "shopper-save", 30, 15)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 2_000);
  if (!("body" in read)) return unreadable(read.why);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  if (otherShopper(me, read.body.account)) return answer({ result: "other-account" }, 409);
  const r = await saveShopperProfile(me.id, read.body);
  if (!r.ok) return answer({ result: "invalid", fields: r.fields }, 400);
  return answer({ result: "ok", profile: await shopperProfile(me.id) });
});
