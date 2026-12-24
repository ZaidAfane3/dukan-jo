import { same } from "@/components/store/item";
import { pagesRule as pagesKind } from "@/components/store/design";
import { enforcePagesSave, startPages } from "@/server/infoPages";
import { readSetting } from "@/server/settings";
import type { Tx } from "../change";

/** After a change of the pages or the design (server/store/design.ts), inside its transaction. His pages: formatted text
    cleaned again here, and a part of the editor Diwan switched off can't be added (server/infoPages.ts), against the pages
    as stored now. A live store that never saved its pages keeps the legal pages' text as it is now. */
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
