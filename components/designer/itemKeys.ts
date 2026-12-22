/* Keys for the cards of a list whose items have no id of their own (banners, perks, licenses, cover backgrounds): an item
   keeps its key when it moves or another one is removed, so what is open in its card (a picture being read or cut) stays
   with that item, not with its place. */

import { useRef } from "react";

/** The list's keys now. An item seen before keeps its own; a new object is a changed copy of what was at its place (an
    edit, or the swapped texts of translations.ts), so it takes that key unless its owner is still in the list. */
export function keysFor(list: readonly object[], known: WeakMap<object, number>, was: readonly number[], next: () => number): number[] {
  const used = new Set<number>();
  const own = list.map((x) => {
    const k = known.get(x);
    if (k === undefined || used.has(k)) return undefined;
    used.add(k);
    return k;
  });
  return own.map((k, i) => {
    if (k !== undefined) return k;
    const at = was[i];
    const key = at !== undefined && !used.has(at) ? at : next();
    used.add(key);
    if (!known.has(list[i])) known.set(list[i], key);
    return key;
  });
}

export function useItemKeys(list: readonly object[]): number[] {
  const known = useRef(new WeakMap<object, number>());
  const was = useRef<number[]>([]);
  const last = useRef(0);
  was.current = keysFor(list, known.current, was.current, () => ++last.current);
  return was.current;
}
