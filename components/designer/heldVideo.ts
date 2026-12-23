import type { StorefrontConfig } from "../storefront/config";

/* His plan has no background video, so the server kept the store's own background instead of the video a save sent, or the
   file he chose can never be sent (serverSync.ts VIDEO_HELD): the open designer takes that background too, in what is on screen and in every Undo and Redo
   step, with his other changes as they are. */

type Background = StorefrontConfig["pageBackground"];
type Step = { config: { pageBackground: Background } };

/* the background the save sent: by its address, or for a video the copy still in this browser it was sent from ("bg-...",
   the same file) */
const isHeld = (b: Background, held: Background) => b.kind === held.kind && b.kind !== "none" && (b.media === held.media || (b.kind === "video" && b.media.startsWith("bg-") && b.name === held.name && b.size === held.size));

/** The design with the store's own background in place of the held video (the same design when it has another one) */
export function withKeptBackground<D extends Step>(d: D, held: Background, kept: Background): D {
  return isHeld(d.config.pageBackground, held) ? { ...d, config: { ...d.config, pageBackground: kept } } : d;
}

/** The same for the design on screen with its Undo (`past`, newest last) and Redo (`future`, next one last) steps. A step
    that only put the video there, or took it away, changes nothing any more: it goes, so no press of Undo does nothing. */
export function keptSteps<D extends Step>(h: { past: D[]; cur: D; future: D[] }, step: (d: D) => D, same: (a: D, b: D) => boolean): { past: D[]; cur: D; future: D[] } {
  const cur = step(h.cur);
  const thin = (list: D[]): D[] => {
    const out: D[] = [];
    let next = cur;
    let nextNew = cur !== h.cur;
    for (let i = list.length - 1; i >= 0; i--) {
      const d = step(list[i]);
      const isNew = d !== list[i];
      if ((isNew || nextNew) && same(d, next)) {
        nextNew = true;
        continue;
      }
      out.push(d);
      next = d;
      nextNew = isNew;
    }
    return out.reverse();
  };
  return { past: thin(h.past), cur, future: thin(h.future) };
}
