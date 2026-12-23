import { db } from "@/server/db";
import { movePicturesOut } from "@/server/media";
import type { Save } from "./context";

/* pictures still inside the data become files, before anything is measured, and only once the
   store link is checked, so a save refused for it leaves no files behind */
export async function picturesRule({ a, set, rewritten }: Save): Promise<void> {
  for (const entry of set) {
    const next = await movePicturesOut(await db(), a.id, entry[0], entry[1]);
    if (next !== null) {
      entry[1] = next;
      rewritten[entry[0]] = next;
    }
  }
}
