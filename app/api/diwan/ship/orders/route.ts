import { answer } from "@/server/auth";
import { isShipTab, isSpeedFilter, listShipOrders } from "@/server/shipOrders";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* Diwan > Dukkan Ship > Orders: GET ?tab=waiting|delivered|failed|cancelled|all&q=<store or order number>&before=<id>
   &speed=all|standard|express|sameDay&sort=fastest (same day first; `before` is then the "rank.id" the batch gave).
   The orders Dukkan Ship delivers, with what the courier needs (server/shipOrders.ts). Owners only ("ship.orders"). */
export const GET = staffRoute("ship.orders", async (req) => {
  const p = req.nextUrl.searchParams;
  const tab = p.get("tab");
  const speed = p.get("speed");
  const out = await listShipOrders(isShipTab(tab) ? tab : "waiting", p.get("q") ?? "", p.get("before"), isSpeedFilter(speed) ? speed : "all", p.get("sort") === "fastest");
  return answer({ result: "ok", ...out });
});
