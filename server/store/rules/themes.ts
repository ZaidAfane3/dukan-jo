import { stripPaidLooks } from "@/components/themeLooks";
import { db } from "@/server/db";
import { cleanThemeState, themeInUse, themeOwner } from "@/server/themeOwnership";
import { savedValues } from "../values";
import type { Save } from "./context";

/* what the browser says about its themes is checked against the purchases Bastah recorded (server/themeOwnership.ts):
   a paid theme the store did not buy leaves its "owned" list, and a save that puts one on the store (as the theme in
   use, or a copy or edit of it in use) is refused for that key, with the design saved with it: both stay as they are
   on the server and come back in "refused" (result "theme-not-bought", the theme), for the page to put back and say
   so. The rest of the save goes on. */
export async function themesRule({ a, set, sent, rewritten, refused }: Save): Promise<void> {
  const themeState = sent.get("seen-themes");
  const designSave = sent.get("seen-storefront");
  const owns = themeState || designSave ? await themeOwner(await db(), a.id) : null;
  if (themeState && owns) {
    const checked = cleanThemeState(themeState[1], owns);
    if (checked.notBought) {
      const held = ["seen-themes", "seen-storefront"].filter((k) => set.some(([s]) => s === k));
      const now = await savedValues(await db(), a.id, held);
      for (const k of held) {
        refused[k] = { result: "theme-not-bought", theme: checked.notBought, value: now.get(k) ?? null };
        set.splice(set.findIndex(([s]) => s === k), 1);
        delete rewritten[k];
      }
    } else if (checked.value !== null) {
      themeState[1] = checked.value;
      rewritten[themeState[0]] = checked.value;
    }
  } else if (designSave && owns) {
    /* the design alone: checked against the theme in use the server has */
    const now = await savedValues(await db(), a.id, ["seen-themes", "seen-storefront"]);
    const inUse = themeInUse(now.get("seen-themes") ?? null);
    if (inUse && !owns(inUse)) {
      refused["seen-storefront"] = { result: "theme-not-bought", theme: inUse, value: now.get("seen-storefront") ?? null };
      set.splice(set.indexOf(designSave), 1);
      delete rewritten["seen-storefront"];
    }
  }
  /* a design kept: never with the looks of a paid theme he did not buy */
  if (owns && designSave && set.includes(designSave)) {
    try {
      const design = JSON.parse(designSave[1]);
      const kept = stripPaidLooks(design, owns);
      if (kept !== design) {
        designSave[1] = JSON.stringify(kept);
        rewritten["seen-storefront"] = designSave[1];
      }
    } catch {
      /* not JSON: the pages read it back as no design */
    }
  }
}
