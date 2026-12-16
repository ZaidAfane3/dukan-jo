import { answer } from "@/server/auth";
import { listStoreCarts } from "@/server/storeCarts";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The carts customers left on the signed-in merchant's own store (server/storeCarts.ts), for Marketing > Abandoned
   carts. Only his own shop's: the account comes from his session, never from the request.
     GET /api/abandoned-carts?range=0|1|2              the last 7 days, the last 30 days, this month, newest first:
                                                       { carts, next, count, recovered (a percent), average,
                                                         open, openValue, recoveredCarts, remindersSent,
                                                         reminded, notReminded, auto: { on } }
                                                       (each cart with its automatic reminders' state, auto)
     GET /api/abandoned-carts?range=...&before=<next>  the page after that one ("Show more") */
export const GET = merchantRoute(async (req, me) => {
  const sp = req.nextUrl.searchParams;
  const range = Number(sp.get("range") ?? 0);
  return answer({ result: "ok", ...(await listStoreCarts(me.id, Number.isInteger(range) ? range : 0, (sp.get("before") ?? "").slice(0, 80) || null)) });
});
