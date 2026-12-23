/* The day an order counts as a sale on the Wallet ("Your sales", server/wallet.ts walletSaleAt): the day it first became
   one, read from its status history, which it keeps even if refunded later (owner, 19 Dec 2026, R1 and R3). */
import { describe, expect, it, vi } from "vitest";

vi.mock("./settings", () => ({ readSettings: async () => ({}) }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { backOf } from "@/components/walletRows";
import { walletSaleAt, type WalletOrder } from "./wallet";
import type { HistoryRow } from "@/components/orderHistory";

const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const pay = (from: string, to: string, at: number): HistoryRow => ({ field: "payment", from, to, at });
const base = (o: Partial<WalletOrder>): WalletOrder => ({
  id: "1", number: 1001, status: "delivered", pay: "cash", payment: "paid", total: 103, placed: t("2026-11-02"), delivered: t("2026-11-03"), history: [], ...o,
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

describe("what the table says was given back", () => {
  it("the amount really given back, not the order's total", () => {
    expect(backOf("refunded", 20, 15)).toEqual({ back: true, part: 15 });
    expect(backOf("refunded", 20, 0)).toEqual({ back: true, part: 0 });
    expect(backOf("refunded", 20, 20)).toEqual({ back: true });
    expect(backOf("refunded", 20, undefined)).toEqual({ back: true });
    expect(backOf("delivered", 20, 5)).toEqual({ part: 5 });
    expect(backOf("delivered", 20, undefined)).toEqual({});
  });
});
