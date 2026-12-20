import { answer } from "@/server/auth";
import { documentsRoute } from "@/server/documents";
import { periodStatement, storeFirstMonth } from "@/server/closedMonths";
import { statementSpan } from "@/components/closedMonths";
import { storeToday } from "@/components/records";

export const dynamic = "force-dynamic";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const real = (d: string) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/* The merchant's Bastah commission statement (the Reports file «كشف عمولة بسطة», server/commissionStatement.ts) for the
   Jordan days ?from=yyyy-mm-dd&to=yyyy-mm-dd (inclusive, any length a report period can have, as the other report files: owner, 19 Dec 2026, no silent cut; days after today hold nothing and are left out; none: this month so far): the
   balance owed at the start, each order delivered in it with its commission, the payments Bastah confirmed in it and the
   balance at the end. Whole months read each closed month as it was saved when it closed and the open one live, opening
   on the last closing balance (server/closedMonths.ts periodStatement). Only the signed-in account's own store. */
export const GET = documentsRoute(async (req, me) => {
  const q = req.nextUrl.searchParams;
  const today = storeToday();
  let from = q.get("from") ?? "";
  let to = q.get("to") ?? "";
  if (!real(from) || !real(to)) {
    from = `${today.slice(0, 7)}-01`;
    to = today;
  }
  /* put in order, never past today and never before the store's first month (components/closedMonths.ts statementSpan) */
  ({ from, to } = statementSpan(from, to, today, await storeFirstMonth(String(me.id))));
  return answer({ result: "ok", statement: await periodStatement(String(me.id), from, to) });
});
