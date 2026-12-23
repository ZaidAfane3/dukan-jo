import type { NextRequest } from "next/server";
import { answer, guarded, tooMany } from "@/server/auth";
import { currentShopper, shopperProfile, shopperTag } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* Whether this browser is signed in to a shopper's account, and his name for the store's account menu:
   GET /api/shopper/me. Only the signed-in shopper's own name, and his account's tag (server/shoppers.ts shopperTag);
   nothing for anyone else. */

export const GET = guarded(async (req: NextRequest) => {
  if (tooMany(req, "shopper-read", 240, 15)) return answer({ result: "slow-down" }, 429);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "ok", signedIn: false });
  const p = await shopperProfile(me.id);
  return p ? answer({ result: "ok", signedIn: true, name: p.name, account: shopperTag(me.id) }) : answer({ result: "ok", signedIn: false });
});
