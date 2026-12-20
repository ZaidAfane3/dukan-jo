import type { PoolClient } from "pg";
import { readSetting } from "./settings";

/* The product editor's «الإشعارات» / "Alerts" section can be switched off in Diwan (platform setting product_alerts).
   While it is off the merchant's page hides it, and the server does not take alert values from a save either: each
   product keeps the ones it already has on the server (a new product gets the editor's starting values), so a page that
   still shows the section (an old tab) can't change them. */

/** The alert fields of a product, and what a new product starts with (the mock-up's: warn at 3 pieces by WhatsApp, tell
    customers by email once more than 15 are back) */
export const ALERT_FIELDS = ["lowAt", "lowBy", "restockMin", "restockBy", "alertsOff"] as const;
export const ALERT_START = { lowAt: 3, lowBy: "whatsapp", restockMin: 15, restockBy: "email" } as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const parse = (v: string | undefined): unknown => {
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

/** A save of the products ("seen-products") while the Alerts section is off: the alert values the server has for each
    product are put back. Run inside the save's transaction. Gives the value to keep (the same text when nothing changed,
    or the section is on). */
export async function keepAlertsWhenOff(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<string> {
  /* through the caller's connection (r3 PR #47: a read through the pool while it holds one, server/settings.ts Reader) */
  if ((await readSetting("product_alerts", c)).on) return value;
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return value;
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]);
  const stored = parse(rows[0]?.value as string | undefined);
  const before = new Map<unknown, Obj>((Array.isArray(stored) ? stored : []).filter(isObj).map((p) => [p.id, p]));
  const out = incoming.map((p) => {
    if (!isObj(p)) return p;
    const was = before.get(p.id);
    const next: Obj = { ...p };
    for (const k of ALERT_FIELDS) {
      /* (a new product starts with its notifications on: no alertsOff) */
      const keep = was ? was[k] : (ALERT_START as Record<string, unknown>)[k];
      if (keep === undefined) delete next[k];
      else next[k] = keep;
    }
    return next;
  });
  const text = JSON.stringify(out);
  return text === JSON.stringify(incoming) ? value : text;
}
