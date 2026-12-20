/* R31: an order he keeps himself that was ever a sale can't be deleted (components/orderDeleteRule.ts everSale, used by
   the Orders page's Delete and remove()). Deleting it would take it out of every page and file, so a closed month that
   counted it would change and a later refund would vanish (finding 3 of 20 Dec 2026). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { factsOf, type HistoryRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { cleanOrder } from "./records";
import { periodSpans, type CountedOrder, type Period } from "./storeNumbers";
import { summaryFigures } from "./sectionNumbers";
import { withHandFacts } from "./useStoreOrders";
import { everSale } from "./orderDeleteRule";

const t = (d: string, hm = "12:00") => new Date(`${d}T${hm}:00+03:00`).getTime();
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const NOV: Period = { kind: "month", year: 2026, month: 11 };
const DEC: Period = { kind: "month", year: 2026, month: 12 };
afterEach(() => vi.useRealTimers());

/* one of his own orders (channel 0) with its facts as the server sends them (factsOf, through JSON) */
function hand(row: Record<string, unknown>, history: HistoryRow[] | null): CountedOrder & { facts?: ReturnType<typeof cleanFacts> } {
  const o = cleanOrder({ customer: "A", phone: "", channel: 0, ...row }) as CountedOrder;
  if (!history) return o;
  const f = cleanFacts(JSON.parse(JSON.stringify(factsOf({ status: o.status, channel: 0, pay: o.pay, payment: o.payment, created: o.created }, history, [], false))));
  return withHandFacts([o], new Map([[o.id, f!]]))[0];
}

/* the Orders page's deletion as the rule allows it: the list after he asks to delete the order */
const afterDelete = <T extends CountedOrder>(list: T[], id: number): T[] => {
  const o = list.find((x) => x.id === id);
  return o && !everSale(o) ? list.filter((x) => x.id !== id) : list;
};

describe("R31: a hand order that was ever a sale can't be deleted", () => {
  it("sold in November, cancelled in December: delete refused, November's figures and December's refund unchanged", () => {
    const now = t("2026-12-05");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    const o = hand({ id: 77, total: 20, status: "cancelled", pay: "cash", created: t("2026-11-10", "10:00"), items: [{ id: 1, name: "Oud", qty: 1, price: 20, cost: 12 }] }, [
      st(null, "pending", t("2026-11-10", "10:00")),
      st("pending", "delivered", t("2026-11-10", "15:00")),
      st("delivered", "cancelled", t("2026-12-03")),
    ]);
    const span = (p: Period) => periodSpans(p, now).span;
    const nov = (list: CountedOrder[]) => {
      const f = summaryFigures(list as never, [], span(NOV), 250);
      return [f.figures.net, f.profit, f.figures.orders];
    };
    const decRefund = (list: CountedOrder[]) => summaryFigures(list as never, [], span(DEC), 250).refunds.net;
    expect(nov([o])).toEqual([20, 8, 1]);
    expect(decRefund([o])).toBe(20);

    expect(everSale(o)).toBe(true);
    const left = afterDelete([o], 77);
    expect(left).toHaveLength(1);
    expect(nov(left)).toEqual([20, 8, 1]);
    expect(decRefund(left)).toBe(20);
  });

  it("an order never a sale (cancelled while still New, or still New) can still be deleted", () => {
    const cancelledNew = hand({ id: 5, total: 9, status: "cancelled", created: t("2026-12-01") }, [st(null, "pending", t("2026-12-01")), st("pending", "cancelled", t("2026-12-02"))]);
    const stillNew = hand({ id: 6, total: 9, status: "pending", created: t("2026-12-01") }, [st(null, "pending", t("2026-12-01"))]);
    expect(everSale(cancelledNew)).toBe(false);
    expect(everSale(stillNew)).toBe(false);
    expect(afterDelete([cancelledNew, stillNew], 5).map((x) => x.id)).toEqual([6]);
  });

  it("with no history kept (the tour), an order that is a sale now can't be deleted; a cancelled one can", () => {
    expect(everSale(hand({ id: 8, total: 9, status: "delivered", created: t("2026-12-01") }, null))).toBe(true);
    expect(everSale(hand({ id: 9, total: 9, status: "cancelled", created: t("2026-12-01") }, null))).toBe(false);
  });

  it("an order moved back to New after it was sold was still a sale", () => {
    const back = hand({ id: 10, total: 9, status: "pending", created: t("2026-11-01") }, [
      st(null, "pending", t("2026-11-01")),
      st("pending", "delivered", t("2026-11-02")),
      st("delivered", "pending", t("2026-11-03")),
    ]);
    expect(everSale(back)).toBe(true);
  });
});
