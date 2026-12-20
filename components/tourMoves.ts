/* The platform tour's status log (closed months, owner 20 Dec 2026, C2): the tour has no server and so no status history;
   each status change made in it is kept here, in the tour's storage (sandboxed and dropped when the tour ends:
   demoSandbox.ts), and storeOrderRows.ts tourFacts dates the tour's orders by it with the server's own rule
   (orderHistory.ts factsOf). So a refund, cancel, move back or late sale made after a month was closed in the browser
   counts in the month it was made, never lost and never twice. */

import type { TourMove } from "./storeOrderRows";

const MOVES = "seen-tour-moves";
const MOVES_MAX = 2000;

/** The status changes made in the tour so far, oldest first */
export function readTourMoves(): TourMove[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MOVES) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((m): m is TourMove => !!m && typeof m === "object" && Number.isSafeInteger(m.id) && typeof m.from === "string" && typeof m.to === "string" && typeof m.at === "number" && (m.doneAt === undefined || typeof m.doneAt === "number"));
  } catch {
    return [];
  }
}

/** Keeps one status change made in the tour (the Orders page); its own copy is what dropTourMove takes back on Undo */
export function noteTourMove(m: TourMove): TourMove {
  try {
    localStorage.setItem(MOVES, JSON.stringify([...readTourMoves(), m].slice(-MOVES_MAX)));
  } catch {
    /* storage full or blocked: the order is dated as it is now */
  }
  return m;
}

/** Takes back a change that was undone */
export function dropTourMove(m: TourMove) {
  try {
    localStorage.setItem(MOVES, JSON.stringify(readTourMoves().filter((x) => !(x.id === m.id && x.at === m.at && x.to === m.to))));
  } catch {
    /* storage blocked */
  }
}

