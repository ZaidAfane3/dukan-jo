import { answer } from "@/server/auth";
import { merchantRoute } from "@/server/tickets";
import { closedMonths, keepKey, storeInputs } from "@/server/closedMonths";
import { markBook } from "@/server/closedMarks";
import { stockAt } from "@/server/reportData";
import { visitStats } from "@/server/storeVisits";
import { listStoreCarts } from "@/server/storeCarts";
import { db } from "@/server/db";
import { planHas, planOf, planRefusal, reportsStart } from "@/server/plans";
import type { Q } from "@/server/wallet";
import { addMonths, CLOSED_CARTS_NOTE, monthOf, monthsOfPeriod, monthSpan, periodFigures, periodFile, wholeMonths, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource, type PageFigures } from "@/components/closedMonths";
import type { VisitStats } from "@/components/visitStats";
import { cleanPeriod } from "@/components/storeNumbers";
import { REPORT_TYPES, type ReportCart } from "@/components/reportColumns";

export const dynamic = "force-dynamic";

/* A month, quarter or year of the signed-in merchant's reports (closed months, owner 20 Dec 2026): each month that has
   ended is read as it was saved when it closed (server/closedMonths.ts: closed the first time it is needed), the open
   month worked out now from the server's data, and the months added up (components/closedMonths.ts).
     GET /api/closed-months?period=<json>&part=figures          the Reports page's figures and the period before's:
                                                               { figures, prev, months }
     GET /api/closed-months?period=<json>&part=file&section=<0-7>&lang=<ar|en>
                                                               one report file with every column: { file, months }
   `period`: {"kind":"month","year":2026,"month":11}, {"kind":"quarter",…,"quarter":4} or {"kind":"year",…};
   `months`: each month and when it closed (null: not closed: the open month, or one whose data could not be read
   whole or that has not settled yet, served live from its own input; `before`: before the store was made). A period
   that has not begun answers 400; 403 "plan": older than his plan's reports go, or a file on a plan without them. `cutBefore`: not every store order could be read (components/orderCut.ts cutNote). Only the
   signed-in account's own store. */
export const GET = merchantRoute(async (req, me) => {
  const sp = req.nextUrl.searchParams;
  let raw: unknown;
  try {
    raw = JSON.parse(sp.get("period") ?? "");
  } catch {
    raw = null;
  }
  const period = cleanPeriod(raw);
  const now = Date.now();
  /* a month, quarter or year that has begun (a future one has no month to show) */
  if (!period || !wholeMonths(period) || !monthsOfPeriod(period, now).length) return answer({ result: "invalid" }, 400);
  const id = String(me.id);
  /* his plan (server/plans.ts): how far back his reports go, whether they show the profit, and the files */
  const plan = await planOf(id);
  const oldest = reportsStart(plan);
  if (oldest && [...monthsOfPeriod(period, now)].sort()[0] < oldest) return answer(planRefusal(plan, "reportHistory"), 403);
  const c = (await db()) as unknown as Q;
  const cur = monthOf(now);
  /* the closed months read for this request (each read once; a month not closable yet is never in it) */
  const known = new Map<MonthKey, ClosedMonthData>();
  const tried = new Set<MonthKey>();
  const closed = async (months: readonly MonthKey[]) => {
    /* with the month before the first, so it no longer changes; each month is read (or tried) once in this request */
    const first = [...months].sort()[0];
    const ask = Array.from(new Set([...months, ...(first ? [addMonths(first, -1)] : [])])).filter((m) => !tried.has(m));
    for (const m of ask) tried.add(m);
    if (ask.length) for (const [m, d] of await closedMonths(id, ask, now, c)) known.set(m, d);
    return new Map(months.filter((m) => known.has(m)).map((m) => [m, known.get(m) as ClosedMonthData]));
  };
  /* the store's orders, products and visits now (every month worked out now reads the same ones) */
  let base: Promise<[Awaited<ReturnType<typeof storeInputs>>, VisitStats | null]> | null = null;
  const baseOf = () => (base ??= Promise.all([markBook(id, c).then((book) => storeInputs(id, c, book)), visitStats(id).catch(() => null)]));
  const src: MonthSource = {
    closed,
    hashKey: keepKey,
    /* a month worked out now from its OWN input (C1): the open month as it is now, with this month's carts; a month that
       ended but is not closed (its data could not be read whole, or it has not settled yet) with its stock at its end
       and the closed-carts line, never this month's */
    live: async (m) => {
      await closed([m, addMonths(m, -1)]);
      const ended = m !== cur;
      const [[b, visits], carts, stockAtEnd] = await Promise.all([
        baseOf(),
        ended ? Promise.resolve(null) : monthCarts(id),
        ended ? stockAt(c as never, id, monthSpan(m).to) : Promise.resolve(undefined),
      ]);
      const input: MonthInput = { orders: b.orders, products: b.products, visits, carts, ...(ended ? { cartsNote: CLOSED_CARTS_NOTE } : {}), ...(stockAtEnd ? { stockAtEnd } : {}), now, cutBefore: b.cutBefore };
      return input;
    },
  };
  const part = sp.get("part");
  if (part === "figures") {
    const got = await periodFigures(period, now, src);
    return answer({ result: "ok", ...(planHas(plan, "reportProfit") ? got : { ...got, figures: withoutProfit(got.figures), prev: withoutProfit(got.prev) }) });
  }
  if (part === "file") {
    if (!planHas(plan, "reportFiles")) return answer(planRefusal(plan, "reportFiles"), 403);
    const section = Number(sp.get("section"));
    const lang = sp.get("lang") === "en" ? "en" : "ar";
    if (!Number.isInteger(section) || section < 0 || section >= REPORT_TYPES) return answer({ result: "invalid" }, 400);
    return answer({ result: "ok", ...(await periodFile(period, section, lang, now, src)) });
  }
  return answer({ result: "invalid" }, 400);
});

/* the figures of a plan without the profit: its costs and profit are 0 (the page shows them locked, never these) */
const withoutProfit = (f: PageFigures): PageFigures => ({ ...f, sum: { ...f.sum, cogs: 0, costs: 0, profit: 0, unknownCost: 0, costsEstimated: false, costedEntries: 0 } });

/* this month's abandoned carts (the server keeps this month's: server/storeCarts.ts range 2), as the files read them:
   never a contact or city */
async function monthCarts(accountId: string): Promise<ReportCart[]> {
  const out: ReportCart[] = [];
  const time = (v: string | null) => (v && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
  let next: string | null = null;
  const from = monthSpan(monthOf(Date.now())).from;
  /* at most 500 pages of 100 (components/reportFiles.ts CART_PAGES_MAX) */
  for (let i = 0; i < 500; i++) {
    const page = await listStoreCarts(accountId, 2, next);
    for (const c of page.carts) {
      const at = time(c.updatedAt) ?? 0;
      if (at < from) continue;
      out.push({ name: c.name, lines: c.lines.map((l) => ({ name: l.name, qty: l.qty, ...(l.size ? { size: l.size } : {}) })), total: c.total, updatedAt: at, reminders: c.reminders, remindedAt: time(c.remindedAt), recovered: c.recovered, order: c.order, recoveredAt: time(c.recoveredAt) });
    }
    next = page.next;
    if (!next) break;
  }
  return out;
}
