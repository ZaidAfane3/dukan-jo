import { answer } from "@/server/auth";
import { documentsRoute } from "@/server/documents";
import { cardOf, storeCommission } from "@/server/commission";

export const dynamic = "force-dynamic";

/* The merchant's Dukkan Card in short, for the pages that offer CliQ (Delivery.tsx PaysPicker): his delivered orders,
   the card he holds, the delivered orders the Silver card needs and whether CliQ is open to him (server/commission.ts) */
export const GET = documentsRoute(async (_req, me) => {
  const s = await storeCommission(me.id);
  const c = await cardOf(me.id, undefined, s);
  return answer({ result: "ok", card: { delivered: c.delivered, index: c.index, cliqOpen: c.cliqOpen, silver: s.silver } });
});
