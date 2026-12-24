/** Removes every key of this storage that starts so (one per store). `storage` is asked for inside, as reading it may
    itself fail (storage turned off: nothing was kept) */
export function dropKeys(storage: () => Storage, start: string): void {
  try {
    const s = storage();
    for (const k of Array.from({ length: s.length }, (_, i) => s.key(i))) if (k?.startsWith(start)) s.removeItem(k);
  } catch {
    /* storage turned off: nothing was kept */
  }
}
