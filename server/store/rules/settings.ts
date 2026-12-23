import { KINDS, readKind } from "@/components/store/kinds";
import { keepInvoiceMarksWhenOff } from "@/server/invoiceMarks";
import { readSetting } from "@/server/settings";
import type { Rule } from "../change";

/* The small settings, asked by a change of them (server/store/change.ts) inside its transaction */

/** The Store link page's QR code choices are kept only while Diwan has the QR code card on (platform setting store_qr):
    with it off the page has no card, and a page still open from before is told so */
export const storeQrRule: Rule<"qr"> = async (client, _a, next) => ((await readSetting("store_qr", client)).on ? next : { no: { status: 409, body: { result: "off" } } });

/** The invoice's watermark and stamp switched off in Diwan: the store keeps the ones the server has */
export const invoiceRule: Rule<"invoice"> = async (client, a, next) => {
  const text = KINDS.invoice.write(next);
  const kept = await keepInvoiceMarksWhenOff(client, a.id, text);
  return kept === text ? next : readKind("invoice", kept);
};

