/* A month's figures and files are made of the orders that count in it (reportColumns.ts ordersIn), not of every order the
   store ever had: the same numbers and the same rows, for random stores. */
import { describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));

import { order, t, TEA, type Mv } from "./closedMonthsFixtures";
import { buildRaw, ordersIn, REPORT_TYPES, type ReportOrder } from "./reportColumns";
import { sectionNumbers, summaryFigures } from "./sectionNumbers";
import { atOnce } from "./steps";
import { customersReport, periodSpans, type Period } from "./storeNumbers";

const NOW = new Date(t("2026-12-20"));

/* the same store each run: a few customers who come back over a year, orders moved days or months later, cancelled,
   given back, and some of his own with no history */
function store(seed: number): ReportOrder[] {
  let s = seed;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const from = t("2025-11-01");
  return Array.from({ length: 160 }, (_, i) => {
    const made = from + Math.floor(r() * (NOW.getTime() - from));
    const later = (days: number) => Math.min(NOW.getTime() - 1, made + Math.floor(r() * days * 86_400_000));
    const paid = r() < 0.4 ? later(40) : 0;
    const end = Math.max(paid, later(60));
    const moves: Mv[] = [
      ...(paid ? [{ at: paid, field: "payment" as const, to: "paid" }] : []),
      ...(r() < 0.8 ? [{ at: end, to: r() < 0.85 ? "delivered" : "cancelled" }] : []),
    ];
    if (moves.at(-1)?.to === "delivered" && r() < 0.15) moves.push({ at: Math.min(NOW.getTime() - 1, end + 20 * 86_400_000), to: "refunded" });
    const price = Math.round(r() * 90_000) / 1000;
    const phone = `07900000${10 + Math.floor(r() * 30)}`;
    const own = r() < 0.2 ? { channel: 0, payment: undefined, facts: undefined } : {};
    return order(i + 1, paid ? "card" : "cash", made, moves, { phone, customer: `C${phone.slice(-2)}`, ...own }, price);
  });
}

const PERIODS: Period[] = [{ kind: "month", year: 2025, month: 12 }, { kind: "month", year: 2026, month: 7 }, { kind: "month", year: 2026, month: 12 }, { kind: "quarter", year: 2026, quarter: 2 }, { kind: "year", year: 2026 }];

describe("a period reads only the orders that count in it", () => {
  it.each([1, 22, 333, 4444])("random store %i: every figure and every file's rows are the same", (seed) => {
    const all = store(seed);
    let left = 0;
    for (const p of PERIODS) {
      const { span } = periodSpans(p, NOW);
      const some = atOnce(ordersIn(all, span));
      left += all.length - some.length;
      const numbers = (o: ReportOrder[]) => [sectionNumbers(o, TEA(), span), summaryFigures(o, TEA(), span), customersReport(o, span)];
      expect(JSON.stringify(numbers(some))).toBe(JSON.stringify(numbers(all)));
      for (let section = 0; section < REPORT_TYPES; section++)
        for (const lang of ["ar", "en"] as const) {
          const file = (orders: ReportOrder[]) => JSON.stringify(buildRaw(section, p, { lang, orders, products: TEA(), visits: null, carts: null, now: NOW }));
          expect(file(some), `${seed} ${JSON.stringify(p)} ${section}`).toBe(file(all));
        }
    }
    /* (and it does leave orders out) */
    expect(left).toBeGreaterThan(100);
  });
});
