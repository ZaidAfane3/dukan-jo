import { storeArabicOnly } from "@/components/storeEnglish";
import { readSetting } from "./settings";

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/** The language a customer's order or basket is kept in (his emails come in it: server/orderNotices.ts,
    server/storeCarts.ts): the one his page sent, but Arabic for a store in Arabic only (its English off while Diwan's
    switch is on, components/storeEnglish.ts), whatever a page sent. null when the page sent none. */
export async function customerLang(c: Queryable, accountId: string, asked: unknown): Promise<"en" | "ar" | null> {
  if (asked !== "en") return asked === "ar" ? "ar" : null;
  const { on } = await readSetting("store_english");
  if (!on) return "en";
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-storefront'`, [accountId]);
  let design: unknown = null;
  try {
    design = typeof rows[0]?.value === "string" ? JSON.parse(rows[0].value as string) : null;
  } catch {
    /* a design that can't be read has English off, as a missing one */
  }
  return storeArabicOnly(design, true) ? "ar" : "en";
}
