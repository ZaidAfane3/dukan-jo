/* Where the toast stack sits (Toast.tsx usePlace), with no page and no React, so it can be tested. */

export type Box = { left: number; top: number; right: number; bottom: number };
export type Place = { side: "start" | "end"; lift: number };

/** The space kept above a button the stack is lifted over, and from the top of the screen */
const GAP = 12;
const hits = (r: Box, q: Box) => q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom;

/** The corner the stack takes: its own (`home`) when it covers none of the buttons there, else the other one, else lifted
    in its own corner until it covers none of them. On a phone both corners are the same place, so it is always lifted.
    When the buttons leave no room up to the top of the screen, it stays just above the first one it would cover. */
export function choosePlace(home: Place["side"], boxes: Record<Place["side"], Box>, buttons: readonly Box[]): Place {
  const away = home === "end" ? "start" : "end";
  const covered = (r: Box) => buttons.filter((b) => hits(r, b));
  if (!covered(boxes[home]).length) return { side: home, lift: 0 };
  if (!covered(boxes[away]).length) return { side: away, lift: 0 };
  const base = boxes[home];
  const at = (lift: number): Box => ({ ...base, top: base.top - lift, bottom: base.bottom - lift });
  let lift = 0;
  let first = 0;
  for (let over = covered(base); over.length; over = covered(at(lift))) {
    lift = Math.ceil(base.bottom - Math.min(...over.map((b) => b.top)) + GAP);
    first ||= lift;
    if (base.top - lift < GAP) return { side: home, lift: Math.min(first, Math.max(0, Math.floor(base.top - GAP))) };
  }
  return { side: home, lift };
}

/** Whether the toast in front went and a new one took its place (Undo pressed, then "Undone"), by the ids before and now,
    the newest last: the mouse or the finger that pressed the first one does not hold the new one */
export const tookPlace = (was: readonly number[], now: readonly number[]): boolean =>
  was.length > 0 && now.length > 0 && !now.includes(was[was.length - 1]) && !was.includes(now[now.length - 1]);

/** Whether the mouse really moved onto the stack: a toast that shows under a resting mouse gets the browser's own
    "mouse entered", at the place the mouse already was (`last`; null: not known yet), and is not held by it */
export const mouseMoved = (last: { x: number; y: number } | null, now: { x: number; y: number }): boolean => !!last && (last.x !== now.x || last.y !== now.y);
