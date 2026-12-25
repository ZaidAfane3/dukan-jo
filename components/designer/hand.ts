/* One movement of the hand is one Undo step in the designer (QA, 23 Dec 2026): pulling a picture inside its frame, holding
   a button down, dragging something in the preview, or a whole cut of a picture (components/ImageCropper.tsx, from its
   opening to Done). Each small move still changes the design, so the preview follows; only the first one makes a step.
   Typing and sliders keep their own rule (a step per box, countStep's `key` and `el`).
   A "hand" is a number: 0 is none. */

let last = 0;
/* the pointer held down now, the cuts open now, and the cut whose change is being made right now */
let held = 0;
const cuts: number[] = [];
let making = 0;
let cancelling = false;
const cancelled = new Set<(hand: number) => void>();

export const newHand = () => ++last;

/** Follows the pointer held down in this window; gives the function that stops it */
export function watchPointer(w: Pick<Window, "addEventListener" | "removeEventListener">): () => void {
  const down = (e: Event) => {
    if ((e as PointerEvent).isPrimary !== false) held = newHand();
  };
  const up = (e: Event) => {
    if ((e as PointerEvent).isPrimary !== false) held = 0;
  };
  const stop = () => (held = 0);
  w.addEventListener("pointerdown", down, true);
  w.addEventListener("pointerup", up, true);
  w.addEventListener("pointercancel", up, true);
  w.addEventListener("blur", stop);
  return () => {
    stop();
    w.removeEventListener("pointerdown", down, true);
    w.removeEventListener("pointerup", up, true);
    w.removeEventListener("pointercancel", up, true);
    w.removeEventListener("blur", stop);
  };
}

/** A cut is open, until the function it gives is called */
export function openCut(hand: number): () => void {
  cuts.push(hand);
  return () => {
    const i = cuts.indexOf(hand);
    if (i >= 0) cuts.splice(i, 1);
  };
}

/** Whether a picture is being cut: each cut shown as he moves it is not sent as a file, nor kept as his work */
export const cutting = () => cuts.length > 0;

/** Runs `fn` as a part of this cut (what it shows as it goes, and its Done) */
export function inCut<T>(hand: number, fn: () => T): T {
  const was = making;
  making = hand;
  try {
    return fn();
  } finally {
    making = was;
  }
}

/** The cut's Cancel: `fn` puts back what was there, then the designer drops the step the cut made (onCutCancel) */
export function cancelCut(hand: number, fn: () => void) {
  cancelling = true;
  try {
    inCut(hand, fn);
  } finally {
    cancelling = false;
  }
  cancelled.forEach((f) => f(hand));
}
export const cutCancelling = () => cancelling;
export function onCutCancel(fn: (hand: number) => void): () => void {
  cancelled.add(fn);
  return () => void cancelled.delete(fn);
}

/* what he does himself while a cut is open (a click elsewhere, a choice in a list) is not the cut's */
const HIS_OWN = /^(click|dblclick|change|submit|drop|drag|key|mouse|touch|pointer)/;

/** The hand a change belongs to. `event`: the type of the event it comes from (window.event), if any. */
export function handOf(event: string | undefined): number {
  if (making) return making;
  if (event === "input") return 0;
  /* the size of the background being cut is written a moment after each cut (pageBackground.tsx) */
  if (cuts.length && !HIS_OWN.test(event ?? "")) return cuts[cuts.length - 1];
  return held;
}

/* The steps: `key` and `el`, the field and box being typed in; `at`, when; `tick`, changes made by one click together;
   `hand`, the movement the last change was part of; `lost`, the Redo steps the last step let go of */
export type Steps<T> = { past: T[]; future: T[]; key: string | null; tick: boolean; el?: EventTarget | null; at?: number; hand?: number; lost?: T[] };

const MOST = 100;

/** Counts a change made to `cur`: a step of its own, or a part of the last one. Gives whether it made a step. */
export function countStep<T>(h: Steps<T>, cur: T, c: { key: string | null; el: EventTarget | null; hand: number; now: number; pause: number }): boolean {
  const paused = h.at !== undefined && c.now - h.at > c.pause;
  const typingOn = (c.key !== null && c.key === h.key) || (!!c.el && c.el === h.el);
  const sameHand = c.hand !== 0 && c.hand === h.hand;
  const step = !h.tick && !sameHand && (paused || !typingOn);
  if (step) {
    h.past.push(cur);
    if (h.past.length > MOST) h.past.shift();
    h.lost = h.future;
    h.future = [];
  }
  h.at = c.now;
  h.key = c.key;
  h.el = c.el;
  h.hand = c.hand;
  return step;
}

/** `cur` is a step of its own, whatever was being typed or held: one Undo brings it back */
export function ownStep<T>(h: Steps<T>, cur: T) {
  h.past.push(cur);
  h.future = [];
  h.key = null;
  h.el = null;
  h.hand = 0;
}

/** A cut was cancelled, and `cur` is as it was before: its step goes (with the one that put the new picture in place, when
    it was a new one), and Redo is as it was. Gives the design to go back to; null when nothing is dropped. */
export function dropCut<T>(h: Steps<T>, cur: T, hand: number, same: (a: T, b: T) => boolean): T | null {
  if (!hand || h.hand !== hand) return null;
  for (let back = 1; back <= 2 && back <= h.past.length; back++) {
    const was = h.past[h.past.length - back];
    if (!same(was, cur)) continue;
    h.past.length -= back;
    if (back === 1 && !h.future.length && h.lost) h.future = h.lost;
    h.key = null;
    h.el = null;
    h.hand = 0;
    return was;
  }
  return null;
}
