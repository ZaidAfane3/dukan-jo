/* The platform tour's status log (closed months, owner 20 Dec 2026, C2): the tour has no server and so no status history;
   each status change made in it is kept here, in the tour's copy (dropped when the tour ends:
   pageStorage.ts), and storeOrderRows.ts tourFacts dates the tour's orders by it with the server's own rule
   (orderHistory.ts factsOf). So a refund, cancel, move back or late sale made after a month was closed in the browser
   counts in the month it was made, never lost and never twice. */

import { hereValue, setHereValues } from "./pageStorage";
import type { TourMove } from "./storeOrderRows";

const MOVES = "seen-tour-moves";
const MOVES_MAX = 2000;

/** The status changes made in the tour so far, oldest first */
export function readTourMoves(): TourMove[] {
  try {
    const raw = JSON.parse(hereValue(MOVES) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((m): m is TourMove => !!m && typeof m === "object" && Number.isSafeInteger(m.id) && typeof m.from === "string" && typeof m.to === "string" && typeof m.at === "number" && (m.doneAt === undefined || typeof m.doneAt === "number"));
  } catch {
    return [];
  }
}

/** Keeps one status change made in the tour (store/backend.ts, tourReturns.ts) */
export function noteTourMove(m: TourMove): void {
  /* (no room: the order is dated as it is now) */
  setHereValues({ [MOVES]: JSON.stringify([...readTourMoves(), m].slice(-MOVES_MAX)) });
}
