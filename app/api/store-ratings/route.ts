import { answer } from "@/server/auth";
import { shownRatings } from "@/server/storeRatings";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's store ratings that its page may show (the ones his customers allowed: server/storeRatings.ts),
   for his own preview of the reviews block in the designer: GET /api/store-ratings gives { ratings }, the same list
   his live store gets with GET /api/public/store/<slug>. */

export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ratings: await shownRatings(me.id) }));
