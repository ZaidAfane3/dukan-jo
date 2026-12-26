/* Work that can stop between its steps (a big store's reports): the server lets other requests in between them
   (server/pause.ts paced), a page does it all at once. No React and no browser APIs. */

/** Work that gives `T` at its end, and may be stopped wherever it yields */
export type Steps<T> = Generator<void, T, void>;

/** All of it at once */
export function atOnce<T>(work: Steps<T>): T {
  for (;;) {
    const s = work.next();
    if (s.done) return s.value;
  }
}

/** How many rows (orders, customers, a file's lines) are gone through before a step ends */
export const STEP_ROWS = 250;

/** What `f` gives for each of `list`, in order (undefined: left out) */
export function* mapSteps<T, U>(list: readonly T[], f: (x: T) => U | undefined, rows = STEP_ROWS): Steps<U[]> {
  const out: U[] = [];
  let n = 0;
  for (const x of list) {
    if (++n % rows === 0) yield;
    const y = f(x);
    if (y !== undefined) out.push(y);
  }
  return out;
}
