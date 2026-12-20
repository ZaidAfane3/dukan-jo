/* The A4 invoice prints each rate its lines kept and the same tax the reports count (finding 27, R14: one shared
   function, storeNumbers.ts orderVatByRate) */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InvoiceSheet, orderSheet, sampleSheet } from "./InvoiceSheet";
import { cleanOrder } from "./records";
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
});

/* R33 (finding 13 of 20 Dec 2026): an old order's invoice decides its tax lines and its tax number from the order (the
   rates its lines kept, the number kept when it was placed), never from today's invoice settings, so it prints the tax
   the reports count whatever he switched later (sheetVat.ts invoiceTax). */
describe("A4 invoice: the tax as it was when the order was placed (R33)", () => {
  const S = { taxOn: true, taxNumber: "123456789", zeroTax: true, invoiceLang: "en" };
  it("a line that kept 16% prints 1.60 whether tax is on or off in the settings now", () => {
    const data = orderSheet(order, "en");
    expect(text(S, data)).toMatch(/Sales tax included \(16%\) 1\.60/);
    expect(text({ ...S, taxOn: false }, data)).toMatch(/Sales tax included \(16%\) 1\.60/);
    expect(text({ ...S, taxOn: false, taxNumber: "", zeroTax: false }, data)).toMatch(/Sales tax included \(16%\) 1\.60/);
    expect(text({ ...S, taxOn: false }, data)).not.toMatch(/\(0%\)/);
  });
  it("an order sold before the store registered (no kept rate) prints no 0% line and no tax number after it registered", () => {
    const before = { ...order, items: [{ id: 1, name: "Oud", qty: 1, price: 11.6 }] } as CountedOrder;
    const t = text(S, orderSheet(before, "en"));
    expect(t).not.toMatch(/Sales tax/);
    expect(t).not.toMatch(/Tax no/);
    /* nor with the number kept as "" (placed while not registered) */
    expect(text(S, orderSheet({ ...before, taxNumber: "" } as CountedOrder, "en"))).not.toMatch(/Tax no/);
  });
  it("the 0% line only for an order whose lines kept 0%, and only when he asked for it", () => {
    const zero = { ...order, items: [{ id: 1, name: "Bread", qty: 1, price: 11.6, vatBp: 0 }] } as CountedOrder;
    expect(text(S, orderSheet(zero, "en"))).toMatch(/Sales tax \(0%\) 0\.00/);
    expect(text({ ...S, zeroTax: false }, orderSheet(zero, "en"))).not.toMatch(/Sales tax/);
  });
  it("the tax number kept with the order is printed, never the one typed later", () => {
    const kept = cleanOrder({ ...order, taxNumber: "111222333" }) as CountedOrder;
    expect(kept.taxNumber).toBe("111222333");
    const t = text({ ...S, taxNumber: "999888777" }, orderSheet(kept, "en"));
    expect(t).toMatch(/Tax no\.?: 111222333/);
    expect(t).not.toMatch(/999888777/);
    /* still printed after he turned tax off: it was registered when it was sold */
    expect(text({ ...S, taxOn: false, taxNumber: "" }, orderSheet(kept, "en"))).toMatch(/Tax no\.?: 111222333/);
  });
  it("an older order with no number kept and a kept rate falls back to the number in the settings now", () => {
    expect(text(S, orderSheet(order, "en"))).toMatch(/Tax no\.?: 123456789/);
  });
  it("the settings page's sample still shows the settings as they are now", () => {
    expect(text(S, sampleSheet("en"))).toMatch(/Tax no\.?: 123456789/);
    expect(text(S, sampleSheet("en"))).toMatch(/Sales tax \(0%\) 0\.00/);
    expect(text({ ...S, taxOn: false, zeroTax: false }, sampleSheet("en"))).not.toMatch(/Tax no|Sales tax/);
  });
});
