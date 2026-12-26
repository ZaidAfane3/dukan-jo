import type { InvoiceSettings } from "@/components/ordersContent";
import { KINDS, readKind } from "@/components/store/kinds";
import type { StoreQrPrefs } from "@/components/storeQr";
import { keepInvoiceMarksWhenOff } from "@/server/invoiceMarks";
import { readSetting } from "@/server/settings";
import type { No, Tx } from "../change";

/* The small settings, asked by a change of them (server/store/change.ts oneRule) inside its transaction */

/** The Store link page's QR code choices are kept only while Diwan has the QR code card on (platform setting store_qr):
    with it off the page has no card, and a page still open from before is told so */
export const storeQrRule = async (t: Tx, next: StoreQrPrefs): Promise<StoreQrPrefs | { no: No }> => ((await readSetting("store_qr", t.client)).on ? next : { no: { status: 409, body: { result: "off" } } });

/** The invoice's watermark and stamp switched off in Diwan: the store keeps the ones the server has */
export const invoiceRule = async ({ client, a }: Tx, next: InvoiceSettings): Promise<InvoiceSettings> => {
  const text = KINDS.invoice.write(next);
  const kept = await keepInvoiceMarksWhenOff(client, a.id, text);
  return kept === text ? next : readKind("invoice", kept);
};
