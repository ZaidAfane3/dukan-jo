/* The product form's sizes as SizesEditor changes them (Products.tsx): what was kept by size moves with it. SizesEditor
   keeps each untouched size the same object, changes one in place (a new object at the same row), adds at the end of its
   list and sorts by moving them, so each size after a change can be matched to the row it was. */

import { sizeSkuKey } from "./reportFacts";
import { sizeName } from "./safeOrder";

/** For each size of `next`, the row of `prev` it was (-1: a new size) */
export function sizeMoves(prev: object[], next: object[]): number[] {
  const used = new Set<number>();
  const at = next.map((z) => {
    const i = prev.indexOf(z);
    if (i >= 0) used.add(i);
    return i;
  });
  if (prev.length === next.length) {
    const free = prev.map((_, i) => i).filter((i) => !used.has(i));
    let k = 0;
    at.forEach((v, j) => {
      if (v < 0) at[j] = free[k++] ?? -1;
    });
  }
  return at;
}

/** A product's own codes (`skus`: each size's under "s:<its name>", reportFacts.ts) after its sizes changed: a renamed size
    keeps its code under its new name (r4 PR #47: renaming "Large" to "XL" left XL with no code and the save dropped
    "s:Large"). Matched by row like the colour cells (moveCells). A removed size's code goes; colours' codes ("c:<id>")
    stay as they are. Nothing renamed or removed: the same object. */
export function moveSizeSkus(skus: Record<string, string>, prev: { name: string }[], next: { name: string }[]): Record<string, string> {
  const at = sizeMoves(prev, next);
  const keyOf = (z: { name: string }) => sizeSkuKey(sizeName(z.name));
  const same = prev.length === next.length && at.every((i, j) => i >= 0 && keyOf(prev[i]) === keyOf(next[j]));
  if (same) return skus;
  /* each size's code by its row before, then put back under each size's name now */
  const was = prev.map((z) => skus[keyOf(z)]);
  const out = { ...skus };
  for (const z of prev) delete out[keyOf(z)];
  at.forEach((i, j) => {
    const v = i >= 0 ? was[i] : undefined;
    if (v !== undefined) out[keyOf(next[j])] = v;
  });
  return out;
}
