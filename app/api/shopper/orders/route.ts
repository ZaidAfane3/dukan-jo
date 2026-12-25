import type { NextRequest } from "next/server";
import { answer, guarded, tooMany } from "@/server/auth";
import { ordersWithReturns } from "@/server/returnAccess";
import { currentShopper, shopperTag } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* «الطلبات» and «طلبات بانتظار الدفع»: GET /api/shopper/orders gives the signed-in shopper's orders in every Bastah store
   (server/shoppers.ts shopperOrders: found by his own mobile's fingerprint, on the server; nothing the page sends can
   name another). 401 "signed-out" without a session. */

export const GET = guarded(async (req: NextRequest) => {
  if (tooMany(req, "shopper-read", 240, 15)) return answer({ result: "slow-down" }, 429);
  const me = await currentShopper(req);
  if (!me) return answer({ result: "signed-out" }, 401);
  return answer({ result: "ok", account: shopperTag(me.id), orders: await ordersWithReturns(me) });
});
