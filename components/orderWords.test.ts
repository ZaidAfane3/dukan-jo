/* A picked up order, or one with nothing to deliver, never speaks of a delivery to its customer, and says the same in the
   emailed receipt as on the pages */
import { describe, expect, it } from "vitest";
import { orderReceipt, type ReceiptOrder } from "@/server/emailWords";
import { CASH_WORDS, shipShown, statusWord, type OrderStatus } from "./orderWords";

const ALL: OrderStatus[] = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"];
describe("the customer's order words", () => {
  it("no delivery in a picked up order or one with nothing to deliver", () => {
    for (const way of ["pickup", "none"] as const) {
      expect([CASH_WORDS[way].en, ...ALL.map((s) => statusWord(s, way, "en"))].join(" ")).not.toMatch(/deliver/i);
      expect(ALL.map((s) => statusWord(s, way, "ar")).join(" ")).not.toMatch(/توصيل/);
    }
    expect(CASH_WORDS.pickup).toEqual({ ar: "الدفع نقدًا عند الاستلام من المتجر", en: "Cash on pickup" });
  });
  it("a delivered order's words are as before", () => {
    expect(ALL.map((s) => statusWord(s, "delivery", "en"))).toEqual(["Awaiting confirmation", "Preparing", "Out for delivery", "Delivered", "Cancelled", "Refunded"]);
    expect(ALL.map((s) => statusWord(s, "delivery", "ar"))).toEqual(["بانتظار التأكيد", "قيد التجهيز", "خرج للتوصيل", "تم التوصيل", "ملغى", "مسترجع"]);
    expect(CASH_WORDS.delivery).toEqual({ ar: "الدفع عند الاستلام", en: "Cash on delivery" });
  });
  it.each([["delivery", "delivery", "own"], ["pickup", "pickup", "pickup"], ["none", "delivery", "none"], ["none", "pickup", "none"]] as const)("the emailed receipt pays the same way: %s (%s, %s)", (way, fulfil, shipBy) => {
    const o = { number: 7, at: Date.UTC(2026, 11, 1), store: "S", items: [], subtotal: 5, delivery: 0, discount: 0, total: 5, pay: "cash", fulfil, shipBy, city: "" } as unknown as ReceiptOrder;
    for (const lang of ["ar", "en"] as const) expect(orderReceipt(lang, o, "customer").stamp?.value).toBe(CASH_WORDS[way][lang]);
  });
});

it("an order cancelled or refunded is never said to wait for Bastah Ship; what Bastah Ship did with it stays", () => {
  const waits = (["pending", "processing", "shipping", "delivered", "cancelled", "refunded"] as const).filter((s) => shipShown(s, "waiting"));
  expect(waits).toEqual(["pending", "processing", "shipping", "delivered"]);
  expect([shipShown("cancelled", "failed"), shipShown("refunded", "delivered")]).toEqual([true, true]);
});
