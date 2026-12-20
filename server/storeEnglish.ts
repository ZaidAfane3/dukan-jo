import { storeDesignLanguage, type StoreLanguage } from "@/components/storeEnglish";
import { readSetting } from "./settings";

type Queryable = { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/** The languages a store is in (components/storeEnglish.ts): its design's «لغة المتجر» / "Store language" while Diwan's
    store_english switch is on, both with it off. Read by the same rule as the merchant's pages (storeDesignLanguage):
    the store's own design once it has one, else the server's copy of the designer's draft (a store not live yet keeps
    its design there), so the reminders page, his customers' emails and the dashboard agree before launch too. A saved
    value that can't be read counts as none (Arabic only). */
export async function storeLangOf(c: Queryable, accountId: string): Promise<StoreLanguage> {
  /* through his connection: a checkout reads this inside its transaction, and asking the pool for a second connection
     while one is held can wait for good once every connection is held so (r3 PR #47, server/settings.ts Reader) */
  const { on } = await readSetting("store_english", c);
  if (!on) return "both";
  const { rows } = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key IN ('seen-storefront', 'seen-design-draft')`, [accountId]);
  const value = (key: string): unknown => {
    const row = rows.find((r) => r.key === key);
    if (!row || typeof row.value !== "string") return undefined;
    try {
      return JSON.parse(row.value) as unknown;
    } catch {
      return null;
    }
  };
  return storeDesignLanguage(value("seen-storefront"), value("seen-design-draft"));
}

/** The language a customer's order or basket is kept in (his emails come in it: server/orderNotices.ts,
    server/storeCarts.ts): the one his page sent, but the store's own for a store in one language (Arabic or English,
    components/storeEnglish.ts), whatever a page sent. null when the page sent none in a store in both. */
export async function customerLang(c: Queryable, accountId: string, asked: unknown): Promise<"en" | "ar" | null> {
  const l = await storeLangOf(c, accountId);
  if (l !== "both") return l;
  return asked === "en" || asked === "ar" ? asked : null;
}
