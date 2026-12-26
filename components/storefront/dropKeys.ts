import type { PageStorage } from "../pageStorage";

/** Removes every key of this storage that starts so (one per store) */
export function dropKeys(storage: PageStorage, start: string): void {
  try {
    for (const k of storage.keys()) if (k.startsWith(start)) storage.removeItem(k);
  } catch {
    /* storage turned off: nothing was kept */
  }
}
