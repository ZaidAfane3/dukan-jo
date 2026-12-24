import { useSyncExternalStore } from "react";
import { storeToday, storeTime, jordanWall } from "../jordanTime";

/* The Jordan date and time the cart prices timed discounts and same day delivery by: the server's, which decides. A
   phone's own can be wrong (its clock set by hand, or old time zone rules that still move Jordan an hour in winter), and
   the cart then showed a total the server refused at every try. Only a difference is kept, from an answer made for this
   page just now (a "changed" answer, or the store read again), and it goes on with the phone's clock. Never from a page
   or an answer a cache may have kept. None heard: the phone's own time, as before. */

/* a slow answer or a few seconds apart is no difference */
const NEAR = 5_000;
/* the page's own copy: the time its download took is no difference either */
const PAGE_NEAR = 60_000;

let off = 0;
const listeners = new Set<() => void>();
const isClock = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** The server's Jordan time (publicStore.ts storeClock), just answered */
export function heardClock(clock: unknown): void {
  if (!isClock(clock)) return;
  const d = clock - jordanWall();
  if (!Number.isFinite(d)) return;
  const next = Math.abs(d) < NEAR ? 0 : d;
  if (Math.abs(next - off) < NEAR && (next === 0) === (off === 0)) return;
  off = next;
  listeners.forEach((f) => f());
}

/** Whether the time a page came with is not this phone's (as put right so far): the phone's is wrong, or the page is old */
export const clockDiffers = (clock: unknown): boolean => isClock(clock) && Math.abs(clock - storeNow()) > PAGE_NEAR;

/* Now, in Jordan, as the server's clock has it */
const storeNow = (now = Date.now()): number => jordanWall(now) + off;

/** A moment of this phone's clock put right: the phone reads the server's Jordan date and hour off it */
export const rightTime = (now = Date.now()): number => now + off;
/** The date and time discounts are tested on (components/discounts.ts DiscountInput) */
export const discountNow = (now = Date.now()): { today: string; now: string } => {
  const at = new Date(rightTime(now));
  return { today: storeToday(at), now: storeTime(at) };
};

/** Draws again when the difference changes; answers it (ms) */
export const useStoreClock = (): number => useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => off, () => 0);
