import type { PoolClient } from "pg";
import { defaultInvoice, INVOICE_KEY } from "@/components/ordersContent";
import { readSetting } from "./settings";

/* The watermark and the stamp of a merchant's invoices (components/Invoices.tsx) can be switched off for every store in
   Diwan (platform setting invoice_marks). While it is off the merchant's page hides both boxes and no invoice draws them,
   and the server does not take them from a save either: the store's invoice settings keep the watermark and stamp the
   server already has (a store that never saved any keeps none), so a page that still shows the boxes (an old tab) can't
   change them. The rest of the invoice settings are saved as usual. */

/** The invoice settings' fields that belong to the watermark and the stamp */
export const MARK_FIELDS = ["watermarkOn", "watermarkImage", "watermarkOpacity", "stampOn", "stampImage", "stampOpacity", "stampPos"] as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const parse = (v: string | undefined): unknown => {
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

/** A save of the invoice settings while Diwan has the watermark and stamp off: those fields are put back as the server
    has them. Run inside the save's transaction. Gives the value to keep (the same text when nothing changed, or the
    switch is on). */
export async function keepInvoiceMarksWhenOff(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<string> {
  /* through the caller's connection (r3 PR #47: a read through the pool while it holds one, server/settings.ts Reader) */
  if ((await readSetting("invoice_marks", c)).on) return value;
  const incoming = parse(value);
  if (!isObj(incoming)) return value;
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [accountId, INVOICE_KEY]);
  const stored = parse(rows[0]?.value as string | undefined);
  const was: Obj = isObj(stored) ? stored : (defaultInvoice as unknown as Obj);
  const next: Obj = { ...incoming };
  for (const k of MARK_FIELDS) {
    const keep = was[k] === undefined ? (defaultInvoice as unknown as Obj)[k] : was[k];
    next[k] = keep;
  }
  const text = JSON.stringify(next);
  return text === JSON.stringify(incoming) ? value : text;
}
