import { answer } from "@/server/auth";
import { orderToReturn, storeReturns } from "@/server/returns";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* An order's lines for a return the merchant opens himself: GET /api/returns/order?source=store|hand&number=N */
export const GET = merchantRoute(async (req, me) => {
  const source = req.nextUrl.searchParams.get("source");
  const number = Number(req.nextUrl.searchParams.get("number"));
  if ((source !== "store" && source !== "hand") || !Number.isSafeInteger(number)) return answer({ result: "invalid" }, 400);
  if (!(await storeReturns(me.id)).on) return answer({ result: "off" }, 403);
  const order = await orderToReturn(me.id, source, number);
  return order ? answer({ result: "ok", order }) : answer({ result: "none" }, 404);
});
