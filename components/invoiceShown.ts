import type { SheetData } from "./InvoiceSheet";
import type { InvoiceSettings } from "./ordersContent";
import { invoiceTax } from "./sheetVat";

/* What a customer's invoice link may hold (server/invoiceEmails.ts invoiceForLink): only what the A4 sheet draws with the
   merchant's own switches (components/InvoiceSheet.tsx). Everything given to that page is in its source, so a part he
   switched off (his pickup address, his phone, the notes...) is taken out here, not only left undrawn. Keep it in step with
   the sheet: invoiceShown.test.tsx draws both and compares. Plain rules: no browser, no database. */

/** The order's facts the sheet draws with these settings; the rest left out */
export function shownSheet(s: InvoiceSettings, data: SheetData): SheetData {
  const { customerAddress, storeAddress, receiver, carrier, weight, eta, phone, note, deliveryNote, policy, vat, discount, discountNames, feeOpen, items, ...rest } = data;
  const has = <K extends keyof SheetData>(on: boolean, k: K, v: SheetData[K]) => (on && v !== undefined ? { [k]: v } : {}) as Partial<Pick<SheetData, K>>;
  return {
    ...rest,
    /* the number as the sheet decides it, so the settings' own one needn't go with it */
    taxNumber: invoiceTax(data, s).number,
    items: items.map(({ image, desc, ...it }) => ({ ...it, ...(s.image && image ? { image } : {}), ...(s.description && desc ? { desc } : {}) })),
    ...has(s.address, "customerAddress", customerAddress),
    ...has(s.address, "storeAddress", storeAddress),
    ...has(s.receiver, "receiver", receiver),
    ...has(!data.noShip, "carrier", carrier),
    ...has(!data.noShip, "weight", weight),
    ...has(!data.noShip, "eta", eta),
    ...has(s.contact, "phone", phone),
    ...has(s.notes, "note", note),
    ...has(s.notes, "deliveryNote", deliveryNote),
    ...has(s.policy, "policy", policy),
    ...(s.summary ? {} : { subtotal: 0, delivery: 0 }),
    ...has(s.summary, "vat", vat),
    ...has(s.summary, "discount", discount),
    ...has(s.summary, "discountNames", discountNames),
    ...has(s.summary, "feeOpen", feeOpen),
  };
}

/** The invoice settings without the words and pictures that are switched off (`marks`: Diwan's invoice_marks) */
export function shownInvoiceSettings(s: InvoiceSettings, marks: boolean): InvoiceSettings {
  return {
    ...s,
    /* already in the order's facts (shownSheet) */
    taxNumber: "",
    thanksText: s.thanks ? s.thanksText : "",
    watermarkImage: marks && s.watermarkOn ? s.watermarkImage : "",
    stampImage: marks && s.stampOn ? s.stampImage : "",
  };
}
