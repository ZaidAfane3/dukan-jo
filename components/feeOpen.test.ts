/* His own courier with no fee set (feeOpen.ts): the invoices and the emails say the store confirms the fee and the total
   is before delivery, as the checkout does, never "0.00" nor "Free" (r2 group 07). And the Instagram import's posts that
   were never read are never taken for an empty account. */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { orderReceipt } from "@/server/emailWords";
import { feeIsOpen, feeOpenWords } from "./feeOpen";
import { InvoiceSheet, orderSheet } from "./InvoiceSheet";
import { markImported } from "./InstagramImport";
import { defaultInvoice } from "./ordersContent";
import type { CountedOrder } from "./storeNumbers";

const order = { id: 7, customer: "x", phone: "", status: "new", channel: 1, created: Date.UTC(2026, 11, 3), total: 10, delivery: 0, feeOpen: true, shipBy: "own", fulfil: "delivery", items: [{ id: 1, name: "Oud", qty: 1, price: 10 }] } as unknown as CountedOrder;
const store = { name: "S", logo: {} as never, color: "#000", url: "" };
const sheet = (o: object, L: "ar" | "en") =>
  renderToStaticMarkup(createElement(InvoiceSheet, { s: { ...defaultInvoice, summary: true, invoiceLang: L } as never, data: orderSheet({ ...order, ...o } as never, L), marks: false, store })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("a delivery fee the store still confirms", () => {
  it("the rule", () => {
    expect(feeIsOpen({ feeOpen: true, delivery: "0.000", ships: true })).toBe(true);
    for (const o of [{ feeOpen: true, delivery: 2, ships: true }, { feeOpen: true, delivery: 0, ships: false }, { feeOpen: null, delivery: 0, ships: true }]) expect(feeIsOpen(o)).toBe(false);
  });
  it.each(["ar", "en"] as const)("the invoice (%s)", (L) => {
    const t = sheet({}, L);
    expect(t).toContain(feeOpenWords[L].byStore);
    expect(t).toContain(feeOpenWords[L].totalBefore);
    expect(t).not.toMatch(/\+ 0/);
    /* free delivery, an older order, a fee, a pickup: as before */
    for (const o of [{ feeOpen: false }, { feeOpen: undefined }, { delivery: 2, total: 12 }, { fulfil: "pickup" }]) expect(sheet(o, L)).not.toContain(feeOpenWords[L].byStore);
  });
  it.each(["ar", "en"] as const)("the emails' receipt (%s), the short one too", (L) => {
    const o = { number: 7, store: "S", at: new Date(order.created), items: [{ name: "Oud", qty: 1, price: 10 }], subtotal: "10", discount: "0", delivery: "0", total: "10", coupon: null, pay: "cash", fulfil: "delivery", shipBy: "own", feeOpen: true, city: null } as never;
    const full = orderReceipt(L, o, "customer");
    expect(full.sums.map((r) => r.value)).toContain(feeOpenWords[L].byStore);
    expect(full.total.label).toBe(feeOpenWords[L].totalBefore);
    expect(orderReceipt(L, o, "short").total.label).toBe(feeOpenWords[L].totalBefore);
    expect(orderReceipt(L, { ...(o as object), feeOpen: false } as never, "customer").total.label).not.toBe(feeOpenWords[L].totalBefore);
  });
});

it("Instagram: posts never read stay unread after an import, read ones are marked", () => {
  expect(markImported(null, new Set(["a"]))).toBeNull();
  expect(markImported([{ id: "a" }, { id: "b" }], new Set(["a"]))).toEqual([{ id: "a", imported: true }, { id: "b" }]);
});
