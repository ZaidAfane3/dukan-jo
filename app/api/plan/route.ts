import { answer } from "@/server/auth";
import { planForMerchant } from "@/server/plans";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's own plan (components/plans.ts, server/plans.ts): its name, price and "paid until", the free
   start's orders while he has none, its limits with what he used of them, and which features it has. Read only: a plan
   is changed by Bastah's staff (app/api/diwan/shops/[id]/plan), and he asks for one with a support ticket. */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await planForMerchant(me.id)) }));
