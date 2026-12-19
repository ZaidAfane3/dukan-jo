import { answer } from "@/server/auth";
import { merchantRoute } from "@/server/tickets";
import { closedMonths, keepKey, periodStatement, storeInputs } from "@/server/closedMonths";
import { visitStats } from "@/server/storeVisits";
import { listStoreCarts } from "@/server/storeCarts";
import { db } from "@/server/db";
import type { Q } from "@/server/commission";
import { monthOf, monthSpan, periodFigures, periodFile, wholeMonths, type MonthInput, type MonthSource } from "@/components/closedMonths";
import { jordanDayKey } from "@/components/jordanTime";
import { cleanPeriod } from "@/components/storeNumbers";
import { REPORT_TYPES, type ReportCart } from "@/components/reportColumns";

export const dynamic = "force-dynamic";

/* A month, quarter or year of the signed-in merchant's reports (closed months, owner 20 Dec 2026): each month that has
   ended is read as it was saved when it closed (server/closedMonths.ts: closed the first time it is needed), the open
   month worked out now from the server's data, and the months added up (components/closedMonths.ts).
     GET /api/closed-months?period=<json>&part=figures          the Reports page's figures and the period before's:
                                                               { figures, prev, months }
     GET /api/closed-months?period=<json>&part=file&section=<0-8>&lang=<ar|en>
                                                               one report file with every column: { file, months }
   `period`: {"kind":"month","year":2026,"month":11}, {"kind":"quarter",…,"quarter":4} or {"kind":"year",…};
   `months`: each month and when it closed (null: not closed: the open month, or one whose data could not be read
   whole, served live). `cutBefore`: not every store order could be read (components/orderCut.ts cutNote). Only the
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
  if (!period || !wholeMonths(period)) return answer({ result: "invalid" }, 400);
  const id = String(me.id);
  const now = Date.now();
  const c = (await db()) as unknown as Q;
  const src: MonthSource = {
    closed: (months) => closedMonths(id, months, now, c),
    hashKey: keepKey,
    live: async () => {
      /* the open month as it is now: its statement opens on the last closed month's closing (periodStatement) */
      const cur = monthOf(now);
      const [base, visits, statement, carts] = await Promise.all([
        storeInputs(id, c),
        visitStats(id).catch(() => null),
        periodStatement(id, `${cur}-01`, jordanDayKey(now), now, c),
        monthCarts(id),
      ]);
      const input: MonthInput = { orders: base.orders, products: base.products, visits, carts, statement, rateBp: base.rateBp, now, cutBefore: base.cutBefore };
      return input;
    },
  };
  const part = sp.get("part");
  if (part === "figures") return answer({ result: "ok", ...(await periodFigures(period, now, src)) });
  if (part === "file") {
    const section = Number(sp.get("section"));
    const lang = sp.get("lang") === "en" ? "en" : "ar";
    if (!Number.isInteger(section) || section < 0 || section >= REPORT_TYPES) return answer({ result: "invalid" }, 400);
    return answer({ result: "ok", ...(await periodFile(period, section, lang, now, src)) });
  }
  return answer({ result: "invalid" }, 400);
});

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
