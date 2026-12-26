import { answer } from "@/server/auth";
import { readSetting } from "@/server/settings";
import { visitStats } from "@/server/storeVisits";
import { merchantRoute } from "@/server/tickets";
import { planHas, planOf, reportsStart } from "@/server/plans";

export const dynamic = "force-dynamic";

/* The visitors of the signed-in merchant's own store at its address (server/storeVisits.ts): the last hour, today,
   yesterday, the last 7 and 30 days, this month, the last 24 hours by hour, the last 30 days by day, where visits came
   from, the most viewed products, and for Reports each day's visits over two years and the last 30 days' visits by
   weekday and hour. Only counts, never anything about a visitor. His dashboard home and Reports read it every minute
   while they are open. With Reports' activity card switched off in Diwan (reports_features), the visits by hour are left
   out. */
export const GET = merchantRoute(async (_req, me) => {
  const [all, features, plan] = await Promise.all([visitStats(me.id), readSetting("reports_features"), planOf(me.id)]);
  /* his plan's months of reports (server/plans.ts): older days are left out, and the busiest times on a plan without them */
  const from = reportsStart(plan);
  const stats = from && all.history ? { ...all, history: all.history.filter((h) => h.day.slice(0, 7) >= from) } : all;
  /* a copy: the stats are shared with other requests for a few seconds (visitStats keeps them) */
  if (!features.activity || !planHas(plan, "busiestTimes")) {
    const { weekHours: _off, ...rest } = stats;
    return answer({ result: "ok", stats: rest });
  }
  return answer({ result: "ok", stats });
});
