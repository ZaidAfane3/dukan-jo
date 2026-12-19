/* Bastah's answer to a merchant's objection («اعترض»: commission waived or corrected) is its own dated entry on the day
   Bastah answered, like a refund (owner, 19 Dec 2026, R1: last week's data never changes): the order's own period keeps
   the commission it had, and the period holding the answer day shows the difference, in Reports' commission, the
   Summary, the profit and the Sales file, in step with the commission statement's "adjusted" line and the Wallet.
   Each case failed before the fix (the answer rewrote the commission on the order's own delivery day). */
import { describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

vi.mock("./settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }) }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { statementAsOf } from "./commissionStatement";
import { merchantRow } from "./storeOrders";
import { type HistoryOrderRow } from "./commission";
import { commissionIn, profitIn, summaryFigures, type OrderCommission } from "@/components/sectionNumbers";
import { serverRows } from "@/components/useStoreOrders";
import { buildFile, type FileInput, type ReportOrder } from "@/components/reportColumns";
import { toFils, type CountedOrder, type Period } from "@/components/storeNumbers";
import type { OrderFacts } from "@/components/orderFacts";

const S = { ...SETTING_DEFAULTS.commission, rateBp: 250 };
const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const monthSpan = (y: number, m: number) => ({ from: t(`${y}-${String(m).padStart(2, "0")}-01`, "00:00"), to: m === 12 ? t(`${y + 1}-01-01`, "00:00") : t(`${y}-${String(m + 1).padStart(2, "0")}-01`, "00:00") });
const DEC = monthSpan(2026, 12);
const JAN = monthSpan(2027, 1);
const fils = (s: string) => Math.round(Number(s) * 1000);

/* order #1001: 100.000 of products (cost 40) at 2.5% = 2.500, placed 1 Dec, delivered 8 Dec; Bastah waived its
   commission on 10 January, answering his objection */
const delivered = t("2026-12-08");
const answeredAt = t("2027-01-10");
const row = (extra: Record<string, unknown> = {}) => ({
  id: "1", number: 1001, created_at: new Date(t("2026-12-01")).toISOString(), status: "delivered", items: [{ id: 1, name: "A", qty: 1, price: 100, cost: 40 }],
  subtotal: "100.000", discount: "0.000", delivery_fee: "0.000", total: "100.000", fulfil: "delivery", customer_name: "A", customer_phone: "0790000001",
  payment_method: "cash", payment_status: "paid", ship_by: "own", commission_bp: 250, commission_at: new Date(delivered).toISOString(), commission_fixed: null, ...extra,
});
/* as Reports reads it (GET /api/orders), with its status history's facts */
const asSent = (r: Record<string, unknown>, facts?: OrderFacts) => serverRows(JSON.parse(JSON.stringify([{ ...merchantRow(r), ...(facts ? { facts } : {}) }])));

describe("an answer in January to an objection on a December order", () => {
  const before = row();
  const waived = row({ commission_fixed: "0", commission_answered_at: new Date(answeredAt).toISOString() });
  /* as factsOf gives it: a sale on the day delivered, no later move in or out of a sale, owing from that day */
  const facts: OrderFacts = { soldAt: delivered, moves: [], owes: [{ at: delivered, on: true }] };

  it("the server sends when Bastah answered", () => {
    expect(merchantRow(waived)).toMatchObject({ commission: 0, commissionAnswered: true, commissionAnsweredAt: answeredAt });
    expect(merchantRow(before)).not.toHaveProperty("commissionAnsweredAt");
  });

  for (const [name, f] of [["with its history", facts], ["older than the history", undefined]] as const) {
    it(`December never changes, January shows the difference (${name})`, () => {
      const was = asSent(before, f);
      const now = asSent(waived, f);
      /* Reports' commission, both ways it is counted (the Summary by the day of the sale, the Wallet note by delivery) */
      for (const by of ["sold", "delivered"] as const) {
        expect(commissionIn(now, DEC, 250, by).fee).toBe(commissionIn(was, DEC, 250, by).fee);
        expect(commissionIn(now, DEC, 250, by).fee).toBe(2.5);
        expect(commissionIn(now, JAN, 250, by)).toMatchObject({ fee: -2.5, adjusted: -2.5, answered: 1, base: 0, orders: 0 });
        expect(commissionIn(was, JAN, 250, by).fee).toBe(0);
        /* over both months: what the Wallet counts for it now (waived: nothing) */
        expect(commissionIn(now, { from: DEC.from, to: JAN.to }, 250, by).fee).toBe(0);
      }
      /* the Summary and the profit: December as it was, the waived 2.500 is January's profit */
      const decBefore = summaryFigures(was, [], DEC, 250);
      const decNow = summaryFigures(now, [], DEC, 250);
      expect([decNow.commission.fee, decNow.costs, decNow.profit]).toEqual([decBefore.commission.fee, decBefore.costs, decBefore.profit]);
      expect(decNow.profit).toBe(57.5);
      const jan = summaryFigures(now, [], JAN, 250);
      expect([jan.commission.fee, jan.costs, jan.profit]).toEqual([-2.5, -2.5, 2.5]);
      expect(profitIn(now, { from: DEC.from, to: JAN.to }, 250).profit).toBe(60_000);
    });
  }

  it("the Sales file: December's rows as before, the answer on 10 January in the commission and profit", () => {
    const input = (orders: ReportOrder[]): FileInput => ({ lang: "en", orders, products: [], visits: null, carts: null, statement: null, rateBp: 250, now: new Date(t("2027-02-01")) });
    const ids = ["day", "net", "commission", "commissionAnswers", "profit"];
    const dec: Period = { kind: "month", year: 2026, month: 12 };
    const jan: Period = { kind: "month", year: 2027, month: 1 };
    const was = asSent(before, facts) as ReportOrder[];
    const now = asSent(waived, facts) as ReportOrder[];
    expect(buildFile(0, ids, dec, input(now)).rows).toEqual(buildFile(0, ids, dec, input(was)).rows);
    const b = buildFile(0, ids, jan, input(now));
    expect(b.rows[0]).toEqual(["Day", "Net sales (products) (JOD)", "Bastah commission (all orders) (JOD)", "Of which Bastah's answers to objections (JOD)", "Profit (JOD)"]);
    const day = b.rows.find((r) => r[0] === "10 January 2027") as string[];
    expect(day.slice(1).map(fils)).toEqual([0, -2500, -2500, 2500]);
    expect(b.rows[b.rows.length - 1].slice(1).map(fils)).toEqual([0, -2500, -2500, 2500]);
    /* in Arabic too */
    expect(buildFile(0, ids, jan, { ...input(now), lang: "ar" }).rows[0][3]).toContain("ردود بسطة على اعتراضات");
  });

  it("the commission statement says the same: December closes as before, January's 'adjusted' is the difference", () => {
    const h: HistoryOrderRow = { id: "1", number: 1001, status: "delivered", pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 100, bp: 250, hours: 72, grace: 7, placed: t("2026-12-01"), delivered, owes: [{ at: delivered, on: true }], history: [] };
    const ob = { order_id: "1", objection_id: 7, covered: 0, decision: "waive", fee: 0, status: "answered", created_at: new Date(t("2026-12-20")).toISOString(), reviewed_at: new Date(answeredAt).toISOString(), reason: "other", corrected: null };
    const NOW = t("2027-02-01");
    const d = statementAsOf([h], S, [], [ob], "2026-12-01", "2026-12-31", NOW);
    const j = statementAsOf([h], S, [], [ob], "2027-01-01", "2027-01-31", NOW);
    expect([d.commission, d.adjusted, d.closing]).toEqual([2.5, 0, 2.5]);
    expect([j.opening, j.commission, j.adjusted, j.closing]).toEqual([2.5, 0, -2.5, 0]);
    expect(toFils(d.commission - d.back + d.adjusted)).toBe(toFils(commissionIn(asSent(waived), DEC, 250, "delivered").fee));
    expect(toFils(j.commission - j.back + j.adjusted)).toBe(toFils(commissionIn(asSent(waived), JAN, 250, "delivered").fee));
  });
});

describe("random stores with answers to objections", () => {
  it("a remade past month never changes, a range is the sum of its months, and each month agrees with the statement and the Wallet", () => {
    let seed = 29;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const DAY = 86_400_000;
    const NOW = t("2027-03-01");
    const months = Array.from({ length: 14 }, (_, i) => ({ y: i < 12 ? 2026 : 2027, m: (i % 12) + 1 }));
    const key = (x: number) => new Date(x + 3 * 3_600_000).toISOString().slice(0, 10);
    for (let k = 0; k < 30; k++) {
      type Case = { h: HistoryOrderRow; ob: Record<string, unknown> | null; answer: { fee: number; at: number } | null; cost: number };
      const cases: Case[] = Array.from({ length: 10 }, (_, i) => {
        const on = t("2026-01-03") + Math.floor(r() * 330) * DAY + Math.floor(r() * 20) * 3_600_000;
        const owes = [{ at: on, on: true }];
        let when = on;
        while (r() < 0.35) {
          when += (1 + Math.floor(r() * 40)) * DAY;
          owes.push({ at: when, on: !owes[owes.length - 1].on });
        }
        const subtotal = Math.round(r() * 90_000) / 1000;
        const was = Math.round(subtotal * 250) / 10_000;
        const h: HistoryOrderRow = { id: String(i + 1), number: 3000 + i, status: owes[owes.length - 1].on ? "delivered" : "refunded", pay: "cash", payment: "paid", subtotal, discount: 0, total: subtotal, bp: 250, hours: 72, grace: 7, placed: on - DAY, delivered: on, owes, history: [] };
        if (r() < 0.5) return { h, ob: null, answer: null, cost: Math.round(r() * subtotal * 500) / 1000 };
        /* raised a few days after delivery, answered (waived or corrected lower) up to 60 days later */
        const raised = on + (1 + Math.floor(r() * 10)) * DAY;
        const at = raised + (1 + Math.floor(r() * 60)) * DAY + Math.floor(r() * 23) * 3_600_000;
        const waive = r() < 0.5;
        const fee = waive ? 0 : Math.floor(r() * was * 1000) / 1000;
        const ob = { order_id: h.id, objection_id: 100 + i, covered: 0, decision: waive ? "waive" : "correct", fee, status: "answered", created_at: new Date(raised).toISOString(), reviewed_at: new Date(at).toISOString(), reason: "other", corrected: waive ? null : fee };
        return { h, ob, answer: { fee, at }, cost: Math.round(r() * subtotal * 500) / 1000 };
      });
      /* each order as Reports reads it at a moment: its moves by then, Bastah's answer only once given */
      const reports = (asOf: number): (CountedOrder & OrderCommission)[] =>
        cases.map(({ h, answer, cost }) => {
          const owes = h.owes.filter((m) => m.at < asOf);
          const owing = owes.length > 0 && owes[owes.length - 1].on;
          const a = answer && answer.at < asOf ? answer : null;
          return {
            id: h.number, customer: "A", phone: "0790000001", total: h.subtotal, delivery: 0, items: [{ id: 1, name: "P", qty: 1, price: h.subtotal, cost }], status: owing ? "delivered" : "refunded",
            channel: 1, store: true, pay: "cash", payment: "paid", created: h.placed, commissionBp: 250, commissionAt: h.delivered as number,
            ...(a ? { commission: a.fee, commissionAnswered: true as const, commissionAnsweredAt: a.at } : {}),
            facts: { soldAt: owes[0]?.at, moves: owes, owes },
          } as unknown as CountedOrder & OrderCommission;
        });
      const today = reports(NOW);
      const objections = cases.flatMap((c) => (c.ob ? [c.ob] : []));
      let sum = 0;
      let profitSum = 0;
      for (const { y, m } of months) {
        const span = monthSpan(y, m);
        const fee = toFils(commissionIn(today, span, 250, "delivered").fee);
        sum += fee;
        profitSum += profitIn(today, span, 250).profit;
        /* the same month remade just after it ended: nothing later had happened yet */
        const then = reports(span.to + 3_600_000);
        expect(toFils(commissionIn(then, span, 250, "delivered").fee)).toBe(fee);
        expect(toFils(commissionIn(then, span, 250, "sold").fee)).toBe(toFils(commissionIn(today, span, 250, "sold").fee));
        expect(profitIn(then, span, 250).profit).toBe(profitIn(today, span, 250).profit);
        /* the statement of the month: its commission − back + adjusted */
        const st = statementAsOf(cases.map((c) => c.h), S, [], objections, key(span.from), key(span.to - 1), NOW);
        expect(toFils(st.commission) - toFils(st.back) + toFils(st.adjusted)).toBe(fee);
      }
      /* a range = the sum of its months */
      const all = { from: monthSpan(2026, 1).from, to: monthSpan(2027, 2).to };
      expect(toFils(commissionIn(today, all, 250, "delivered").fee)).toBe(sum);
      expect(toFils(commissionIn(today, all, 250, "sold").fee)).toBe(sum);
      expect(profitIn(today, all, 250).profit).toBe(profitSum);
      /* over all time: what the Wallet's ledger counts owed now (no payments: the closing balance) */
      expect(toFils(statementAsOf(cases.map((c) => c.h), S, [], objections, "2026-01-01", "2027-02-28", NOW).closing)).toBe(sum);
    }
  });
});
