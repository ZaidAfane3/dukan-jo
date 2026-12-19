/* A past commission statement is the same whenever it is made (owner, 19 Dec 2026, R1): each order owes commission
   while its status history says it was delivered and paid, never by what it is today. A refund, cancel or move back
   after a period is its own "commission back" line in the period it happened in; a payment marked later counts from
   that day; the next period opens on this one's closing. Each case failed before the fix. */
import { describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

vi.mock("./settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }) }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { statementAsOf } from "./commissionStatement";
import { walletSaleAt, type HistoryOrderRow } from "./commission";
import { cleanStatement, toFils } from "@/components/commissionStatement";
import type { HistoryRow } from "@/components/orderHistory";

const S = SETTING_DEFAULTS.commission;
const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const pay = (from: string, to: string, at: number): HistoryRow => ({ field: "payment", from, to, at });

/* 100.000 at 2.5% = 2.500, delivered (cash) 3 Nov */
const base = (o: Partial<HistoryOrderRow>): HistoryOrderRow => ({
  id: "1", number: 1001, status: "delivered", pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 103, bp: 250, hours: 72, grace: 7,
  placed: t("2026-11-02"), delivered: t("2026-11-03"), owes: [{ at: t("2026-11-03"), on: true }], history: [], ...o,
});
const NOW = t("2027-01-15");
const month = (rows: HistoryOrderRow[], from: string, to: string, now = NOW) => statementAsOf(rows, S, [], [], from, to, now);

describe("a past statement as it stood", () => {
  it("a refund after the period never changes it: November is the same on 1 Dec and after the 5 Dec refund", () => {
    const before = base({});
    const after = base({ status: "refunded", payment: "test", owes: [{ at: t("2026-11-03"), on: true }, { at: t("2026-12-05"), on: false }] });
    const novEarly = month([before], "2026-11-01", "2026-11-30", t("2026-12-01"));
    const novLate = month([after], "2026-11-01", "2026-11-30");
    expect(toFils(novLate.closing)).toBe(toFils(novEarly.closing));
    expect(toFils(novLate.commission)).toBe(2500);
    expect(novLate.orders.map((o) => o.n)).toEqual([1001]);
    /* December opens on November's closing and gives the commission back on its own line */
    const dec = month([after], "2026-12-01", "2026-12-31");
    expect(toFils(dec.opening)).toBe(toFils(novLate.closing));
    expect(toFils(dec.back)).toBe(2500);
    expect(toFils(dec.adjusted)).toBe(0);
    expect(toFils(dec.closing)).toBe(0);
    /* and it closes: opening + commission − back + adjusted − paid = closing */
    expect(cleanStatement(JSON.parse(JSON.stringify(dec)))).not.toBeNull();
  });

  it("a card order whose payment is marked after the period counts from that day, not in the closed period", () => {
    const card = base({ id: "2", number: 1002, pay: "card", payment: "paid", delivered: t("2026-11-20"), owes: [{ at: t("2026-12-04"), on: true }] });
    const nov = month([card], "2026-11-01", "2026-11-30");
    expect(toFils(nov.closing)).toBe(0);
    expect(nov.orders).toEqual([]);
    const dec = month([card], "2026-12-01", "2026-12-31");
    expect(dec.orders.map((o) => o.n)).toEqual([1002]);
    expect(toFils(dec.commission)).toBe(2500);
  });

  it("delivered and refunded in the same period: a row whose commission came back", () => {
    const quick = base({ status: "refunded", owes: [{ at: t("2026-11-03"), on: true }, { at: t("2026-11-10"), on: false }] });
    const nov = month([quick], "2026-11-01", "2026-11-30");
    expect(nov.orders[0]).toMatchObject({ n: 1001, state: "back", covered: 0, left: 0 });
    expect(toFils(nov.commission) - toFils(nov.back)).toBe(0);
    expect(toFils(nov.closing)).toBe(0);
  });

  it("random stores: every month opens on the last closing, closes to the fils, and a remade month never changes", () => {
    let seed = 11;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let k = 0; k < 40; k++) {
      const rows: HistoryOrderRow[] = Array.from({ length: 12 }, (_, i) => {
        const on = t("2026-01-01") + Math.floor(r() * 300) * 86_400_000;
        const owes = [{ at: on, on: true }];
        let when = on;
        while (r() < 0.4) {
          when += (1 + Math.floor(r() * 40)) * 86_400_000;
          owes.push({ at: when, on: !owes[owes.length - 1].on });
        }
        return base({ id: String(i + 1), number: 2000 + i, subtotal: Math.round(r() * 90_000) / 1000, placed: on - 86_400_000, delivered: on, owes });
      });
      const payments = Array.from({ length: 5 }, () => ({ day: new Date(t("2026-01-01") + Math.floor(r() * 330) * 86_400_000).toISOString().slice(0, 10), amount: Math.round(r() * 3000) / 1000, method: "cliq" as const, reference: "" }));
      let last: number | null = null;
      for (let m = 0; m < 12; m++) {
        const from = new Date(Date.UTC(2026, m, 1)).toISOString().slice(0, 10);
        const to = new Date(Date.UTC(2026, m + 1, 0)).toISOString().slice(0, 10);
        const s = statementAsOf(rows, S, payments, [], from, to, NOW);
        expect(toFils(s.opening) + toFils(s.commission) - toFils(s.back) + toFils(s.adjusted) - toFils(s.paid)).toBe(toFils(s.closing));
        /* no objections: nothing to adjust */
        expect(toFils(s.adjusted)).toBe(0);
        if (last !== null) expect(toFils(s.opening)).toBe(last);
        last = toFils(s.closing);
        /* the same month made just after it ended (the later moves not happened yet) */
        const end = t(new Date(Date.UTC(2026, m + 1, 1)).toISOString().slice(0, 10), "00:00") + 3600_000;
        const then = rows.map((o) => ({ ...o, owes: o.owes.filter((x) => x.at < end) }));
        expect(toFils(statementAsOf(then, S, payments.filter((p) => p.day <= to), [], from, to, end).closing)).toBe(toFils(s.closing));
      }
    }
  });
});

describe("the Wallet's 'Your sales': by the day of the sale (R3)", () => {
  it("an order placed 28 Nov and delivered 2 Dec is a December sale, and stays one after a refund", () => {
    const history = [st(null, "pending", t("2026-11-28")), st("pending", "delivered", t("2026-12-02")), pay("unpaid", "paid", t("2026-12-02"))];
    expect(walletSaleAt(base({ placed: t("2026-11-28"), delivered: t("2026-12-02"), history }))).toBe(t("2026-12-02"));
    const refunded = [...history, st("delivered", "refunded", t("2027-01-05"))];
    expect(walletSaleAt(base({ status: "refunded", payment: "test", placed: t("2026-11-28"), delivered: t("2026-12-02"), history: refunded }))).toBe(t("2026-12-02"));
  });
  it("an order older than the history: delivered on its delivery day; a card order not paid: no sale", () => {
    expect(walletSaleAt(base({ placed: t("2026-11-28"), delivered: t("2026-12-02") }))).toBe(t("2026-12-02"));
    expect(walletSaleAt(base({ pay: "card", payment: "test" }))).toBeNull();
  });
});
