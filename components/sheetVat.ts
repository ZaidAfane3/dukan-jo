/* The sales tax lines of an invoice (R25): the A4 invoice the merchant prints (components/InvoiceSheet.tsx orderSheet)
   and the one his customer opens from the invoice email (server/invoiceEmails.ts invoiceForLink) both print them from
   here, so both read the one function the reports read (storeNumbers.ts orderVatByRate: each line's kept rate,
   orderFacts.ts lineVatBp, on its exact share of the order's net, lineShares). Plain rules: no browser APIs, no
   database, so the server and the pages share them. */

import { cleanOrder, type Order } from "./records";
import { fromFils, orderVatByRate } from "./storeNumbers";

/** One rate's line on an invoice: the rate (hundredths of a percent, 1600 = 16%) and the tax inside the prices, JOD */
export type SheetVatLine = { bp: number; amount: number };

/** The sales tax lines an order's invoice prints, by rate, or undefined when none of its lines kept a rate (a store not
    registered for sales tax, or an older order): the same amounts the reports count. */
export function sheetVat(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): SheetVatLine[] | undefined {
  const vat = orderVatByRate(o);
  return vat ? vat.map((v) => ({ bp: v.bp, amount: fromFils(v.vat) })) : undefined;
}

/** What an invoice prints of the store's sales tax (R33): its tax lines by rate, the «(0%) 0.00» line, and the tax
    number. An order's invoice decides from the order itself, never from today's invoice settings, so turning tax on or
    off later never changes an old invoice, and it prints the same tax the reports count:
    - the tax lines: each rate above 0 its lines kept (`vat`, sheetVat), whatever the settings say now;
    - the 0% line: only when its lines kept rates and all of them were 0%, and he asked for it («إظهار حقول الضريبة عند
      كون قيمتها صفرًا», `zeroTax`, how he likes his invoices to look); an order that kept no rate (the store was not
      registered then) prints none;
    - the tax number: the one kept with the order when it was placed (`taxNumber`, "" when the store was not registered
      then). An older order with none kept: the number in the settings now, only when its lines kept a rate (it was sold
      while registered), and nothing more is claimed about it.
    The settings page's sample (`sample`) shows the settings as they are now. */
export function invoiceTax(
  data: { vat?: readonly SheetVatLine[]; taxNumber?: string; sample?: boolean },
  s: { taxOn: boolean; taxNumber: string; zeroTax: boolean },
): { lines: SheetVatLine[]; zero: boolean; number: string } {
  if (data.sample) return { lines: [], zero: s.zeroTax, number: s.taxOn ? s.taxNumber : "" };
  const kept = data.vat !== undefined && data.vat.length > 0;
  const lines = (data.vat ?? []).filter((v) => v.bp > 0);
  return {
    lines,
    zero: kept && !lines.length && s.zeroTax,
    number: data.taxNumber !== undefined ? data.taxNumber : kept ? s.taxNumber : "",
  };
}

/** An order as the database keeps it (store_orders: its raw lines with their kept rate and product discount, total,
    delivery_fee and discount), read as the reports read it (records.ts cleanOrder, the same cleaning the merchant's
    orders get: server/storeOrders.ts sends delivery_fee as the order's delivery), for sheetVat. */
export function vatOrderOfRow(row: { number?: unknown; items?: unknown; total?: unknown; delivery_fee?: unknown; discount?: unknown }): Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon"> {
  const o = cleanOrder({ id: Number(row.number) || 1, items: row.items, total: Number(row.total) || 0, delivery: Number(row.delivery_fee) || 0, discount: Number(row.discount) || 0 });
  return { total: o?.total ?? 0, items: o?.items, delivery: o?.delivery, discount: o?.discount };
}
