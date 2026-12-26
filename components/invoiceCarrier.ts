import type { Lang } from "./content";
import { invoiceWords } from "./ordersContent";

/** Who delivers an order, as its invoice says it: the merchant's A4 (InvoiceSheet.tsx orderSheet) and the one his
    customer opens (server/invoiceEmails.ts invoiceForLink). It is the order's own way (`shipBy`); only an order from
    before it was kept goes by the store's delivery settings today. One added by hand (`hand`) never goes with Bastah
    Ship. Undefined: not known, or nothing to deliver, so the invoice leaves the line out. */
export function invoiceCarrier(o: { pickup: boolean; shipBy?: unknown; hand?: boolean }, shipping: { mode?: unknown; name?: string } | null | undefined, L: Lang): string | undefined {
  const w = invoiceWords[L];
  if (o.pickup || o.shipBy === "pickup") return w.pickup;
  const way = o.shipBy || (shipping?.mode === "seen" ? "dukkan" : shipping?.mode);
  if (way === "dukkan") return o.hand ? undefined : w.carrier1;
  return way === "own" ? shipping?.name || w.ownCourier : undefined;
}
