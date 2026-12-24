/* The public store's checkout, remembered in this tab while an order is not known to be in (Cart.tsx CartPanel): so one
   press never becomes two orders, and a reload never brings back details he has changed since. */

import { dropKeys } from "./dropKeys";
import { forgetCartKeys } from "./visitorCart";

/** The basket's checkout and «اشترِ الآن» / "Buy it now" each keep their own: one never answers for the other */
export type Checkout = "basket" | "quick";

/** What he chose and wrote for this order only (his name, mobile, city… are kept by keepDetails) */
export type CheckoutNow = { note: string; deliveryNote: string; fulfil: string; contact: string; pay: string; speed: string };
const NOW_KEYS = ["note", "deliveryNote", "fulfil", "contact", "pay", "speed"] as const;

/** `key` and `fp`: the order on its way, its key and the order as sent (JSON); both "" once the server refused it.
    `prev`: the keys of the sends before it that got no answer. `now`: his choices as they are now, not as sent. */
export type KeptAttempt = { key: string; fp: string; prev: string[]; now: Partial<CheckoutNow> };

const ATTEMPTS = "bastah-checkout";
/** Where a customer's details are kept for a store, in this browser (Cart.tsx keepDetails), before the store's link */
export const DETAILS = "bastah-details:";
const attemptStore = (slug: string, which: Checkout) => `${ATTEMPTS}${which === "quick" ? "-quick" : ""}:${slug.trim().toLowerCase()}`;
const ATTEMPT_KEY = /^[A-Za-z0-9-]{16,64}$/;

export function keptAttempt(slug: string, which: Checkout): KeptAttempt | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(attemptStore(slug, which)) ?? "null") as { key?: unknown; fp?: unknown; prev?: unknown; now?: unknown } | null;
    if (!v || typeof v !== "object") return null;
    const prev = Array.isArray(v.prev) ? v.prev.filter((k): k is string => typeof k === "string" && ATTEMPT_KEY.test(k)).slice(-5) : [];
    const n = v.now && typeof v.now === "object" ? (v.now as Record<string, unknown>) : {};
    const now: Partial<CheckoutNow> = {};
    for (const k of NOW_KEYS) if (typeof n[k] === "string") now[k] = (n[k] as string).slice(0, 1000);
    const waiting = typeof v.key === "string" && ATTEMPT_KEY.test(v.key) && typeof v.fp === "string";
    return waiting ? { key: v.key as string, fp: v.fp as string, prev, now } : prev.length || Object.keys(now).length ? { key: "", fp: "", prev, now } : null;
  } catch {
    return null;
  }
}

/** Kept as an order is sent; null: an order is in, nothing is left to remember */
export function keepAttempt(slug: string, which: Checkout, v: { key: string; fp: string } | null, prev: string[] = []) {
  if (!slug) return;
  try {
    if (v) sessionStorage.setItem(attemptStore(slug, which), JSON.stringify({ ...v, prev: prev.filter((k) => k !== v.key), now: keptAttempt(slug, which)?.now }));
    else sessionStorage.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: the key still holds until the page is left */
  }
}

/** The server refused the order (it is not in): the order as it was sent is forgotten, the keys that got no answer and
    his choices stay */
export function attemptRefused(slug: string, which: Checkout, prev: string[]) {
  if (!slug) return;
  try {
    const now = keptAttempt(slug, which)?.now ?? {};
    if (prev.length || Object.keys(now).length) sessionStorage.setItem(attemptStore(slug, which), JSON.stringify({ prev, now }));
    else sessionStorage.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: nothing was kept */
  }
}

/** His choices as he changes them, from the first press of Place until an order is in (nothing kept before it) */
export function keepNow(slug: string, which: Checkout, now: CheckoutNow) {
  try {
    const v = JSON.parse(sessionStorage.getItem(attemptStore(slug, which)) ?? "null") as object | null;
    if (v && typeof v === "object") sessionStorage.setItem(attemptStore(slug, which), JSON.stringify({ ...v, now }));
  } catch {
    /* storage turned off */
  }
}

/* the checkouts open on the page: they hold the details too, and would keep them again */
const open = new Set<() => void>();
/** `f` runs when the shopper's details are forgotten; gives the function that stops it */
export function onForgotten(f: () => void): () => void {
  open.add(f);
  return () => void open.delete(f);
}
/** The shopper signed out or deleted his account (ShopperAccount.tsx): what he typed at any store's checkout in this
    browser goes, so the next person on a shared phone or computer doesn't find it filled in. A customer who never signed
    in keeps his. */
export function forgetCheckouts(): void {
  dropKeys(() => localStorage, DETAILS);
  dropKeys(() => sessionStorage, ATTEMPTS);
  forgetCartKeys();
  open.forEach((f) => f());
}

/** Whether the server said what became of an order. No answer, a server error (a gateway that gave up waiting) or a
    success whose body was cut off on the way: the order may be in, so its key is kept and sent with the next one. */
export const orderAnswered = (status: number, body: unknown): boolean =>
  status >= 200 && status < 500 && status !== 408 && !(status < 300 && typeof (body as { result?: unknown } | null)?.result !== "string");
