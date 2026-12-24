import { same } from "@/components/store/item";
import { pagesRule as pagesKind } from "@/components/store/design";
import { db } from "@/server/db";
import { enforcePagesSave, startPages } from "@/server/infoPages";
import { keepLegalPages } from "@/server/legalPages";
import { readSetting } from "@/server/settings";
import type { Tx } from "../change";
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

/** The two rules above for a change of the pages or the design (server/store/design.ts), inside its transaction */
export async function keptPages(t: Tx): Promise<void> {
  const pages = await t.held.value("pages");
  if (!same(pages, await t.was("pages"))) {
    const kept = await enforcePagesSave(t.client, pagesKind.write(pages), await readSetting("info_pages", t.client), t.a.id);
    if (kept === null) return;
    t.held.setValue("pages", pagesKind.read(JSON.parse(kept)));
    /* the page can't tell what was made of them: it reads them again (components/store/design.ts designMine) */
    t.say({ fixed: null });
  } else if (!pages.saved && (await t.held.value("design")).config) {
    t.held.setValue("pages", { list: await startPages(t.client, t.a.id), saved: true });
  }
}
