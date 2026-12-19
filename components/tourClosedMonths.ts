/* The platform tour's closed months (owner, 20 Dec 2026): the tour has no server, so its made-up store's months that have
   ended are closed here, in the browser, with the very same closing function a real store's are closed with on the
   server (components/closedMonths.ts closeMonth), from the tour's own orders and products, and kept in the tour's
   storage ("seen-tour-closed-months", dropped when the tour ends: demoSandbox.ts), so the tour shows saved months the
   same way: a closed month is worked out once and read as saved after that. */

import { addMonths, chainStatement, cleanClosed, CLOSED_CARTS_NOTE, closeMonth, monthEnded, monthOf, monthSpan, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "./closedMonths";
import { jordanDayKey } from "./jordanTime";
import type { Product } from "./records";
import { tourStatement, type ReportCart, type ReportOrder } from "./reportColumns";
import { readTourCarts } from "./demoData";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { toFils } from "./storeNumbers";
import type { VisitStats } from "./visitStats";

/* in the tour's storage (a store kept only in this browser: its own) */
const KEY = "seen-closed-months";

/** The tour's abandoned carts of a span (demoData.ts), as the files read a real store's: never a contact or city */
export function tourCarts(span: { from: number; to: number }): ReportCart[] {
  return readTourCarts()
    .filter((c) => c.at >= span.from && c.at < span.to)
    .sort((a, b) => b.at - a.at)
    .map((c) => ({ name: c.name, lines: c.lines.map((l) => ({ name: l.name, qty: l.qty })), total: c.total, updatedAt: c.at, reminders: c.sent, remindedAt: null, recovered: c.back, order: null, recoveredAt: null }));
}

function readKept(): Map<MonthKey, ClosedMonthData> {
  const out = new Map<MonthKey, ClosedMonthData>();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    for (const [m, v] of Object.entries(raw)) {
      const d = cleanClosed(v);
      if (d && d.month === m) out.set(m, d);
    }
  } catch {
    /* nothing kept, or storage blocked: closed again from the tour's orders */
  }
  return out;
}

function writeKept(all: Map<MonthKey, ClosedMonthData>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all)));
  } catch {
    /* storage full or blocked: the months stay closed in this page only */
  }
}

/* this page's copy for the same list of orders, so a storage that refuses still closes each month once */
const memories = new WeakMap<object, Map<MonthKey, ClosedMonthData>>();

/** The tour's months (and those of a store kept only in this browser, with no server to close them) as a MonthSource (components/closedMonths.ts periodFigures, periodFile): its ended months closed
    once from its orders (every one from its first order's month, so each statement opens on the last closing), the
    open month worked out now */
export function browserSource(input: { orders: ReportOrder[]; products: Product[]; visits: VisitStats | null; now: number }): MonthSource {
  const c = SETTING_DEFAULTS.commission;
  const statementOf = (m: MonthKey, to: string) => tourStatement(input.orders, c.rateBp, c.payHours, `${m}-01`, to, input.now);
  const monthInput = (m: MonthKey, carts: ReportCart[] | null): MonthInput => ({
    orders: input.orders,
    products: input.products,
    visits: input.visits,
    carts,
    ...(carts ? {} : { cartsNote: CLOSED_CARTS_NOTE }),
    statement: statementOf(m, monthEnded(m, input.now) ? jordanDayKey(monthSpan(m).to - 1) : jordanDayKey(input.now)),
    rateBp: c.rateBp,
    now: input.now,
  });
  let memory = memories.get(input.orders);
  if (!memory) memories.set(input.orders, (memory = new Map()));
  const mem = memory;
  const closed = async (months: readonly MonthKey[]) => {
    const kept = readKept();
    for (const [m, d] of mem) if (!kept.has(m)) kept.set(m, d);
    const ended = months.filter((m) => monthEnded(m, input.now)).sort();
    const out = new Map<MonthKey, ClosedMonthData>();
    if (!ended.length) return out;
    let first = ended[0];
    for (const o of input.orders) if (o.created > 0 && monthOf(o.created) < first) first = monthOf(o.created);
    let prev: ClosedMonthData | null = null;
    let changed = false;
    for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) {
      let d = kept.get(m);
      if (!d) {
        d = closeMonth(m, monthInput(m, null), { hashKey: (k) => k, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
        kept.set(m, d);
        mem.set(m, d);
        changed = true;
      }
      prev = d;
    }
    if (changed) writeKept(kept);
    for (const m of ended) out.set(m, kept.get(m) as ClosedMonthData);
    return out;
  };
  return {
    closed,
    hashKey: (k) => k,
    live: async () => {
      const cur = monthOf(input.now);
      const m = monthInput(cur, tourCarts({ from: monthSpan(cur).from, to: input.now + 1 }));
      const last = (await closed([addMonths(cur, -1)])).get(addMonths(cur, -1));
      return last?.statement && m.statement ? { ...m, statement: chainStatement(m.statement, toFils(last.statement.closing)) } : m;
    },
  };
}
