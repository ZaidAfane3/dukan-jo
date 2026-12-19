import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { stockAt } from "@/server/reportData";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's stock as it was at a moment, from the stock history (server/reportData.ts stockAt), for the
   Inventory report file's «المخزون في نهاية الفترة» / "Stock at period end":
     GET /api/stock-history?at=<ms>    { stock: { <product id>: count, or null for no limit } }
   Only his own products as they are now (the file lists those); a moment in the future is now. */
export const GET = merchantRoute(async (req, me) => {
  const at = Number(req.nextUrl.searchParams.get("at"));
  if (!Number.isSafeInteger(at) || at <= 0) return answer({ result: "invalid" }, 400);
  return answer({ result: "ok", stock: await stockAt(await db(), me.id, Math.min(at, Date.now())) });
});
