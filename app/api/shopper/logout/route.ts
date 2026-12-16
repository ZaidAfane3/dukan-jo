import type { NextRequest } from "next/server";
import { answer, guarded, sameOrigin } from "@/server/auth";
import { endShopperSession } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* «تسجيل الخروج»: POST /api/shopper/logout ends this browser's session (its row is deleted, the cookie emptied) */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const res = answer({ result: "ok" });
  await endShopperSession(res, req);
  return res;
});
