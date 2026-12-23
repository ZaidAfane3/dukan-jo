import { db } from "@/server/db";
import { enforcePagesSave } from "@/server/infoPages";
import { keepLegalPages } from "@/server/legalPages";
import type { readSetting } from "@/server/settings";
import { savedKeys } from "../values";
import { MAX_VALUE, tooBig, type Client, type Refusal, type Save } from "./context";

/** Inside the transaction. `pagesSwitches`: Diwan's info_pages, read before it. */
export async function pagesRule({ a, set, sent, rewritten }: Save, client: Client, pagesSwitches: Awaited<ReturnType<typeof readSetting<"info_pages">>> | null): Promise<Refusal | null> {
  const pagesEntry = sent.get("seen-pages");
  /* his info pages: formatted text cleaned again here, and a part of the editor Diwan switched off can't be added
     (server/infoPages.ts), against the pages as stored now, read and held in this transaction (a save of the pages
     running at the same time can't make this one put back an older copy); the browser gets back what was kept */
  if (pagesEntry && pagesSwitches && set.includes(pagesEntry)) {
    const kept = await enforcePagesSave(client, pagesEntry[1], pagesSwitches, a.id);
    if (kept !== null) {
      if (kept.length > MAX_VALUE) return tooBig("seen-pages");
      pagesEntry[1] = kept;
      rewritten["seen-pages"] = kept;
    }
  }
  return null;
}

/* a live store that never saved its pages keeps the legal pages' text as it is now (server/legalPages.ts): on the
   save that opens it, or the first save of a store live from before. Saved already: a problem here is tried again. */
export async function legalPagesRule({ a, set }: Save): Promise<void> {
  if (set.some(([k]) => k === "seen-pages")) return;
  const pool = await db();
  const has = await savedKeys(pool, a.id, ["seen-storefront", "seen-pages"]);
  if (has.has("seen-storefront") && !has.has("seen-pages")) await keepLegalPages(pool, a.id).catch((e) => console.error("[pages] keeping legal pages", a.id, e));
}
