import type { Steps } from "@/components/steps";

/* The site is one program: while it adds up a big store's orders, nobody else's page is answered. So long work is done a
   little at a time, and what waits is let in between. */

/** How long a piece of work goes on before it lets others in (ms) */
const HOLD_MS = 12;

/** Lets every request that waits be served first */
export const pause = (): Promise<void> => new Promise((r) => setImmediate(r));

/** Work given in steps (components/steps.ts), done with a pause each time it has gone on for HOLD_MS */
export async function paced<T>(work: Steps<T>): Promise<T> {
  for (;;) {
    const began = performance.now();
    for (;;) {
      const s = work.next();
      if (s.done) return s.value;
      if (performance.now() - began > HOLD_MS) break;
    }
    await pause();
  }
}
