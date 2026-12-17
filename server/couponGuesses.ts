import { countTry, limitReached, visitorIp } from "./auth";
import { readSetting } from "./settings";

/* The limit on guessing a store's discount codes (owner, decision #36, 17 Dec 2026), for the two places that tell whether
   a code exists: the cart's coupon box (app/api/public/store/<slug>/coupon) and placing an order with a code (…/orders).
   Only wrong codes count, and a right code is never refused because of what others typed (before, 300 wrong codes from a
   few addresses switched every code of a store off for 15 minutes):
   - each visitor (network address) may type Diwan's `visitorStore` wrong codes in `blockHours` at one store; with the
     last one he is blocked from trying codes at that store for `blockHours`, and starts again with his full allowance
     after it. Counted per store only (owner, 17 Dec 2026: "count per stores"): mobile carriers (Zain, Orange, Umniah)
     put many customers behind one address, so wrong codes at other stores never block anyone here. Diwan's older
     `visitor` number (all stores together) is still read and saved but no longer used;
   - a store's wrong codes from every visitor together are counted too, against a much higher ceiling (`store` in 15
     minutes): past it, a visitor's next wrong code there blocks him at that store at once, so many addresses can't share
     out the guessing; right codes still go through.
   The numbers are Diwan's (platform setting coupon_guesses). Kept in this server's memory, like every limit on tries. */

const STORE_MINUTES = 15;
/* each visitor's wrong codes (`n`, counted from `start`) and the end of his block (`until`); at most KEYS_MAX keys, the
   least recently used dropped first, and ended ones swept as the list fills */
type Count = { n: number; start: number; until: number };
const counts = new Map<string, Count>();
const KEYS_MAX = 50_000;

function countOf(key: string, ms: number, now: number): Count {
  let c = counts.get(key);
  if (c) counts.delete(key);
  /* a block that ended, or a count older than its time: a fresh start */
  if (!c || (c.until && c.until <= now) || (!c.until && now - c.start >= ms)) c = { n: 0, start: now, until: 0 };
  counts.set(key, c);
  if (counts.size > KEYS_MAX) {
    for (const [k, v] of counts) if (v.until ? v.until <= now : now - v.start >= ms) counts.delete(k);
    const drop = counts.size - Math.floor(KEYS_MAX * 0.9);
    if (drop > 0) Array.from(counts.keys()).slice(0, drop).forEach((k) => counts.delete(k));
  }
  return c;
}

/** Before a code is checked: null when this visitor can't try a code now (answer "slow-down"), else the function to
    call once the answer is known, with whether the code was a wrong one. His try is taken before the code is checked,
    so guesses sent at the same moment can't all pass while the first ones are still being checked; it is given back
    when the code was not a wrong one. */
export async function couponTry(req: { headers: Pick<Headers, "get"> }, slug: unknown): Promise<((wrong: boolean) => void) | null> {
  const limits = await readSetting("coupon_guesses");
  const ms = limits.blockHours * 3_600_000;
  const ip = visitorIp(req);
  const shop = String(slug ?? "").toLowerCase().slice(0, 64);
  const now = Date.now();
  const here = countOf(`coupon-wrong-shop:${shop}@${ip}`, ms, now);
  if (here.until > now || here.n >= limits.visitorStore) return null;
  here.n++;
  const shopKey = `coupon-wrong-store:${shop}`;
  /* the store was over its ceiling before this code was checked */
  const flooded = limitReached(shopKey, limits.store, STORE_MINUTES);
  let done = false;
  return (wrong) => {
    if (done) return;
    done = true;
    if (!wrong) {
      here.n = Math.max(0, here.n - 1);
      return;
    }
    const at = Date.now();
    countTry(shopKey, STORE_MINUTES);
    /* his last wrong code allowed: blocked for the whole time from now, then a fresh allowance */
    const stop = (c: Count) => Object.assign(c, { n: 0, start: at, until: at + ms });
    if (flooded || here.n >= limits.visitorStore) stop(here);
  };
}
