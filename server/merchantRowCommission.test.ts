import { describe, expect, it } from "vitest";
import { ledger, type OrderRow } from "./commission";
import { merchantRow } from "./storeOrders";
import { commissionIn } from "@/components/sectionNumbers";
import { serverRows } from "@/components/useStoreOrders";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

/* Reports' commission and the Wallet's are one: each delivered store order carries its commission as the ledger counts
   it (Bastah's answer to an objection applied) and the day it counts on (review 19 Dec 2026) */
const DAY = 86_400_000;
const placed = new Date(2026, 11, 1, 10).getTime();
const delivered = new Date(2026, 11, 8, 10).getTime();
const row = (id: number, extra: Record<string, unknown> = {}) => ({
  id: String(id), number: 1000 + id, created_at: new Date(placed).toISOString(), status: "delivered", items: [{ id: 1, name: "A", qty: 1, price: 100 }],
  subtotal: "100.000", discount: "0.000", delivery_fee: "3.000", total: "103.000", fulfil: "delivery", customer_name: "A", customer_phone: "0790000001",
  payment_method: "cash", payment_status: "paid", ship_by: "own", commission_bp: 250, commission_at: new Date(delivered).toISOString(), commission_fixed: null, ...extra,
});

describe("merchantRow commission", () => {
  it("sends each delivered order's commission as the ledger counts it, and the day it counts on", () => {
    const rows = [row(1), row(2, { commission_fixed: "0" }), row(3, { commission_fixed: "1.250" }), row(4, { status: "shipping", commission_at: null })];
    const sent = rows.map(merchantRow);
    expect(sent[0]).toMatchObject({ commission: 2.5, commissionAt: delivered });
    expect(sent[0]).not.toHaveProperty("commissionAnswered");
    expect(sent[1]).toMatchObject({ commission: 0, commissionAnswered: true });
    expect(sent[2]).toMatchObject({ commission: 1.25, commissionAnswered: true });
    expect(sent[3]).not.toHaveProperty("commission");
    expect(sent[3]).not.toHaveProperty("commissionAt");

    /* the Wallet's ledger on the same orders */
    const s = { ...SETTING_DEFAULTS.commission, rateBp: 250 };
    const orders: OrderRow[] = rows.map((r) => ({ id: r.id, number: r.number, status: r.status, pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 103, bp: 250, hours: null, grace: null, placed, delivered: r.status === "delivered" ? delivered : null }));
    const held = new Map([
      ["2", { open: false, covered: 0, decision: "waive" as const, fee: 0, raised: 0, answeredAt: 0 }],
      ["3", { open: false, covered: 0, decision: "correct" as const, fee: 1.25, raised: 0, answeredAt: 0 }],
    ]);
    const wallet = ledger(orders, s, 0, Date.now(), held).total;
    const reports = commissionIn(serverRows(JSON.parse(JSON.stringify(sent))), { from: delivered - DAY, to: delivered + DAY }, 500);
    expect(wallet).toBe(3.75);
    expect(reports.fee).toBe(wallet);
    /* placed in the week before, so the placed-day period has none of it */
    expect(commissionIn(serverRows(JSON.parse(JSON.stringify(sent))), { from: placed - DAY, to: placed + DAY }, 500).fee).toBe(0);
  });
  it("leaves an older order with no kept rate and no answer to the store's rate now, as the ledger does", () => {
    const sent = merchantRow(row(5, { commission_bp: null }));
    expect(sent).not.toHaveProperty("commission");
    expect(commissionIn(serverRows([JSON.parse(JSON.stringify(sent))]), { from: delivered - DAY, to: delivered + DAY }, 300).fee).toBe(3);
  });
});
