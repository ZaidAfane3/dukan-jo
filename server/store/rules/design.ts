import { lightPage } from "@/components/storefront/lightPage";
import { backgroundVideoOff, planHas, planOf } from "@/server/plans";
import { savedValue } from "../values";
import type { Client, Save } from "./context";

/* The store's design (seen-storefront). Whose theme it is: rules/themes.ts; when it may open the store: rules/live.ts */

/* a design kept: always a light store (owner, 15 Dec 2026; components/storefront/lightPage.ts). A dark page background or
   light page text becomes the starter design's light page and dark text, and the veil over a page picture is at least
   PAGE_VEIL_MIN; the kept value comes back in "rewritten", so the designer shows what the store keeps */
export function lightDesignRule({ set, sent, rewritten }: Save): void {
  const designSave = sent.get("seen-storefront");
  if (designSave && set.includes(designSave)) {
    try {
      const design = JSON.parse(designSave[1]);
      const kept = lightPage(design);
      if (kept !== design) {
        designSave[1] = JSON.stringify(kept);
        rewritten["seen-storefront"] = designSave[1];
      }
    } catch {
      /* not JSON: the pages read it back as no design */
    }
  }
}

/** Inside the transaction */
export async function backgroundVideoRule({ a, set, sent, rewritten, planHeld }: Save, client: Client): Promise<void> {
  const designSave = sent.get("seen-storefront");
  /* a background video his plan doesn't have (server/plans.ts), against the design as stored now */
  if (designSave && set.includes(designSave) && designSave[1].includes('"video"')) {
    if (!planHas(await planOf(a.id, client), "backgroundVideo")) {
      const kept = backgroundVideoOff(await savedValue(client, a.id, "seen-storefront"), designSave[1]);
      if (kept !== null) {
        designSave[1] = kept;
        rewritten["seen-storefront"] = kept;
        planHeld.backgroundVideo = true;
      }
    }
  }
}
