import { answer, readJson } from "@/server/auth";
import { markShipOrder } from "@/server/shipOrders";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* PATCH /api/diwan/ship/orders/<id> { state: "delivered" | "failed" | "waiting", note?, was? }: staff mark a Bastah Ship
   order delivered, not delivered (note: why) or back to waiting (server/shipOrders.ts markShipOrder). 409 "cancelled":
   the store cancelled or refunded it; 409 "changed": another staff member marked it since (`was`: the mark shown);
   409 "return-open": its products came back through a return the store has not finished. */
export const PATCH = staffRoute("ship.orders", async (req, me, ctx) => {
  const body = await readJson(req, 2_000);
  if (!body) return answer({ result: "invalid" }, 400);
  const r = await markShipOrder(req, me, String(ctx.params.id ?? ""), body);
  if (r === "invalid") return answer({ result: "invalid" }, 400);
  if (r === "none") return answer({ result: "none" }, 404);
  if (r === "cancelled" || r === "return-open" || r === "changed") return answer({ result: r }, 409);
  return answer({ result: "ok" });
});
