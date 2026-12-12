import { answer } from "@/server/auth";
import { documentsRoute } from "@/server/documents";
import { walletOf } from "@/server/commission";
import { storeToday } from "@/components/records";

export const dynamic = "force-dynamic";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const real = (d: string) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/* The merchant's Wallet (components/Wallet.tsx): his sales for a period (?from=yyyy-mm-dd&to=yyyy-mm-dd, Jordan days,
   at most a year and a few days; none: this month so far), Dukkan's commission he owes of all time, his Dukkan Card and
   his ways to pay. Only the signed-in account's own store. */
export const GET = documentsRoute(async (req, me) => {
  const q = req.nextUrl.searchParams;
  const today = storeToday();
  let from = q.get("from") ?? "";
  let to = q.get("to") ?? "";
  if (!real(from) || !real(to)) {
    from = `${today.slice(0, 7)}-01`;
    to = today;
  }
  if (from > to) [from, to] = [to, from];
  if (Date.parse(to) - Date.parse(from) > 400 * 86_400_000) return answer({ result: "invalid" }, 400);
  return answer({ result: "ok", wallet: await walletOf(String(me.id), from, to) });
});
