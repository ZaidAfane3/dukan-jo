import { GOAL_COLOR_KEY } from "@/components/goalColor";
import { INVOICE_KEY } from "@/components/ordersContent";
import { STORE_QR_KEY } from "@/components/storeQr";
import { keepInvoiceMarksWhenOff } from "@/server/invoiceMarks";
import { readSetting } from "@/server/settings";
import type { Client, Save } from "./context";

/* The small settings: the store link's QR code, the goal's bar and the invoice */

export async function storeQrRule({ set }: Save): Promise<void> {
  /* the Store link page's QR code choices (logo, colour) are kept only while Diwan has the QR code card on (platform
     setting store_qr): with it off the page has no card, and a save of them from an old page is left out, not stored */
  const qrSave = set.findIndex(([k]) => k === STORE_QR_KEY);
  if (qrSave >= 0 && !(await readSetting("store_qr")).on) set.splice(qrSave, 1);
}

export function goalColourRule({ sent, rewritten }: Save): void {
  /* the colour of his monthly goal's bar: merchants no longer choose one (owner, 16 Dec 2026), so an old saved colour
     is kept empty and comes back in "rewritten", and the bar shows in Bastah's colours */
  const goalColor = sent.get(GOAL_COLOR_KEY);
  if (goalColor) {
    const kept = "";
    if (kept !== goalColor[1]) {
      goalColor[1] = kept;
      rewritten[GOAL_COLOR_KEY] = kept;
    }
  }
}

/** Inside the transaction */
export async function invoiceRule({ a, set, rewritten }: Save, client: Client): Promise<void> {
  /* the invoice's watermark and stamp switched off in Diwan: the store keeps the ones the server has */
  const invoiceEntry = set.find(([k]) => k === INVOICE_KEY);
  if (invoiceEntry) {
    const kept = await keepInvoiceMarksWhenOff(client, a.id, invoiceEntry[1]);
    if (kept !== invoiceEntry[1]) {
      invoiceEntry[1] = kept;
      rewritten[INVOICE_KEY] = kept;
    }
  }
}
