/* The products picked by hand for a block (ids in his order). A picked product he hid is not in the designer's list but stays
   picked, so it comes back in its place when he shows it again: these keep it there. */

/** The shown product `id` changes places with the shown one before it (d = -1) or after it (1); the hidden ones between and
    around them stay where they are. The same list when there is nowhere to go. */
export function swapShown(ids: number[], shown: readonly number[], id: number, d: -1 | 1): number[] {
  const i = shown.indexOf(id);
  const other = i < 0 ? undefined : shown[i + d];
  if (other === undefined) return ids;
  return ids.map((x) => (x === id ? other : x === other ? id : x));
}

/** `id` picked last. With the saved list full (`max`), the oldest pick that is not in the store's list now gives its place,
    so the new one is never cut off when it is saved; the same list when every pick is shown. */
export function addPick(ids: number[], shown: readonly number[], id: number, max: number): number[] {
  if (ids.includes(id)) return ids;
  if (ids.length < max) return [...ids, id];
  const out = ids.find((x) => !shown.includes(x));
  return out === undefined ? ids : [...ids.filter((x) => x !== out), id];
}
