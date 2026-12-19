/* The A4 invoice of a store registered for sales tax prints each rate its lines kept and the same tax the reports count
   (finding 27, R14: one shared function, storeNumbers.ts orderVatByRate) */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InvoiceSheet, orderSheet } from "./InvoiceSheet";
import { defaultInvoice } from "./ordersContent";
import { orderVat, type CountedOrder } from "./storeNumbers";

const order = { id: 1046, customer: "x", phone: "", status: "delivered", channel: 1, created: Date.UTC(2026, 11, 3), total: 14.6, delivery: 3, items: [{ id: 1, name: "Oud", qty: 1, price: 11.6, vatBp: 1600 }] } as CountedOrder;
const store = { name: "S", logo: {} as never, color: "#000", url: "" };
const text = (s: object, data: object) => renderToStaticMarkup(createElement(InvoiceSheet, { s: { ...defaultInvoice, summary: true, ...s } as never, data: data as never, marks: false, store })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("A4 invoice: the sales tax the reports count", () => {
  it("a taxed store prints «ضريبة المبيعات (مشمولة) 16%» 1.60, never «(0%) 0.00», for an order whose line kept 16%", () => {
    const data = orderSheet(order, "ar");
    expect(data.vat).toEqual([{ bp: 1600, amount: 1.6 }]);
    expect(orderVat(order)).toBe(1_600);
    const t = text({ taxOn: true, taxNumber: "123456789", zeroTax: true, invoiceLang: "ar" }, data);
    expect(t).toMatch(/ضريبة المبيعات \(مشمولة\) 16% 1\.60/);
    expect(t).not.toMatch(/\(0%\)/);
  });
  it("in English, one line per rate when the lines kept different rates", () => {
    const mixed = { ...order, total: 18.6, items: [...(order.items ?? []), { id: 2, name: "Box", qty: 1, price: 4, vatBp: 400 }] } as CountedOrder;
    const data = orderSheet(mixed, "en");
    expect(data.vat).toEqual([
      { bp: 1600, amount: 1.6 },
      { bp: 400, amount: 0.154 },
    ]);
    const t = text({ taxOn: true, taxNumber: "123456789", invoiceLang: "en" }, data);
    expect(t).toMatch(/Sales tax included \(16%\) 1\.60/);
    expect(t).toMatch(/Sales tax included \(4%\) 0\.154 /);
  });
  it("the 0% line only when there is no tax to show and he asked for it; a store with no tax number prints none", () => {
    const untaxed = { ...order, items: [{ id: 1, name: "Oud", qty: 1, price: 11.6 }] } as CountedOrder;
    expect(text({ taxOn: true, taxNumber: "123456789", zeroTax: true, invoiceLang: "en" }, orderSheet(untaxed, "en"))).toMatch(/Sales tax \(0%\) 0\.00/);
    expect(text({ taxOn: false, taxNumber: "", invoiceLang: "en" }, orderSheet(order, "en"))).not.toMatch(/Sales tax/);
  });
});
