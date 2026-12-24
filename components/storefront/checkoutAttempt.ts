/* The public store's checkout, remembered in this tab while an order is not known to be in (Cart.tsx CartPanel): so one
   press never becomes two orders, and a reload never brings back details he has changed since. */

import { dropKeys } from "./dropKeys";
import { pageLocal, pageTab } from "../pageStorage";
import { forgetCartKeys } from "./visitorCart";

/** The basket's checkout and «اشترِ الآن» / "Buy it now" each keep their own: one never answers for the other */
export type Checkout = "basket" | "quick";

/** What he chose and wrote for this order only (his name, mobile, city… are kept by keepDetails) */
export type CheckoutNow = { note: string; deliveryNote: string; fulfil: string; contact: string; pay: string; speed: string };
const NOW_KEYS = ["note", "deliveryNote", "fulfil", "contact", "pay", "speed"] as const;

/** The key of an order as it was sent. `of`: what a "Buy it now" is of (its product, size and colour), as one of another
    product is another purchase; "" for the basket, which is one checkout however it changes. */
export type SentKey = { key: string; of: string };
/** An order on its way: `fp` is the order as sent (JSON) */
export type Attempt = SentKey & { fp: string };
/** `key` and `fp`: the order on its way; both "" once the server refused it. `prev`: the sends before it that got no
    answer. `now`: his choices as they are now, not as sent. */
export type KeptAttempt = Attempt & { prev: SentKey[]; now: Partial<CheckoutNow> };

const ATTEMPTS = "bastah-checkout";
/** Where a customer's details are kept for a store, in this browser (Cart.tsx keepDetails), before the store's link */
export const DETAILS = "bastah-details:";
const attemptStore = (slug: string, which: Checkout) => `${ATTEMPTS}${which === "quick" ? "-quick" : ""}:${slug.trim().toLowerCase()}`;
const ATTEMPT_KEY = /^[A-Za-z0-9-]{16,64}$/;
/* (one kept before 24 Dec 2026 is a key alone, with no word on what it was of) */
const sentKey = (k: unknown): SentKey | null => {
  const v = typeof k === "string" ? { key: k } : (k as Partial<SentKey> | null);
  return v && ATTEMPT_KEY.test(String(v.key)) && (v.of === undefined || typeof v.of === "string") ? { key: String(v.key), of: v.of ?? "" } : null;
};

export function keptAttempt(slug: string, which: Checkout): KeptAttempt | null {
  try {
    const v = JSON.parse(pageTab.getItem(attemptStore(slug, which)) ?? "null") as { key?: unknown; of?: unknown; fp?: unknown; prev?: unknown; now?: unknown } | null;
    if (!v || typeof v !== "object") return null;
    const prev = Array.isArray(v.prev) ? v.prev.flatMap((k) => sentKey(k) ?? []).slice(-5) : [];
    const n = v.now && typeof v.now === "object" ? (v.now as Record<string, unknown>) : {};
    const now: Partial<CheckoutNow> = {};
    for (const k of NOW_KEYS) if (typeof n[k] === "string") now[k] = (n[k] as string).slice(0, 1000);
    const { fp } = v;
    const last = sentKey(v);
    return last && typeof fp === "string" ? { ...last, fp, prev, now } : prev.length || Object.keys(now).length ? { key: "", of: "", fp: "", prev, now } : null;
  } catch {
    return null;
  }
}

/** Kept as an order is sent; null: an order is in, nothing is left to remember but the sends of another "Buy it now" */
export function keepAttempt(slug: string, which: Checkout, v: Attempt | null, prev: SentKey[] = []) {
  if (!slug) return;
  try {
    if (v) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ ...v, prev: prev.filter((k) => k.key !== v.key), now: keptAttempt(slug, which)?.now }));
    else if (prev.length) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ prev }));
    else pageTab.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: the key still holds until the page is left */
  }
}

/** The server refused the order (it is not in): the order as it was sent is forgotten, the keys that got no answer and
    his choices stay */
export function attemptRefused(slug: string, which: Checkout, prev: SentKey[]) {
  if (!slug) return;
  try {
    const now = keptAttempt(slug, which)?.now ?? {};
    if (prev.length || Object.keys(now).length) pageTab.setItem(attemptStore(slug, which), JSON.stringify({ prev, now }));
    else pageTab.removeItem(attemptStore(slug, which));
  } catch {
    /* storage turned off: nothing was kept */
  }
}

/** His choices as he changes them, from the first press of Place until an order is in (nothing kept before it) */
export function keepNow(slug: string, which: Checkout, now: CheckoutNow) {
  try {
    const v = JSON.parse(pageTab.getItem(attemptStore(slug, which)) ?? "null") as object | null;
    if (v && typeof v === "object") pageTab.setItem(attemptStore(slug, which), JSON.stringify({ ...v, now }));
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
  dropKeys(pageLocal, DETAILS);
  dropKeys(pageTab, ATTEMPTS);
  forgetCartKeys();
  open.forEach((f) => f());
}

/** What to tell him when a choice of his can't be had now (`fields`, as the server refused them), by the checkout's own
    words. `pays`: how many ways to pay the store has now. Null: it was none of these. */
export const refusedChoice = (fields: ReadonlySet<string>, pays: number): "noPay" | "optionsChanged" | "errPay" | null =>
  fields.has("pay") && !pays ? "noPay" : fields.has("city") || fields.has("fulfil") ? "optionsChanged" : fields.has("pay") ? "errPay" : null;

/** Whether the server said what became of an order. No answer, a server error (a gateway that gave up waiting) or a
    success whose body was cut off on the way: the order may be in, so its key is kept and sent with the next one. */
export const orderAnswered = (status: number, body: unknown): boolean =>
  status >= 200 && status < 500 && status !== 408 && !(status < 300 && typeof (body as { result?: unknown } | null)?.result !== "string");
