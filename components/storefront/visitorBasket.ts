import { pageLocal } from "../pageStorage";
import { cartQty, ORDER_LIMITS, priceCart, productId, sizeOf, UNLIMITED_STOCK } from "../safeOrder";
import type { LostLine } from "./Cart";
import { basketKey, basketParts } from "./basketKeys";
import type { StoreProduct } from "./useStoreData";

/* The public store (app/[slug]) keeps a visitor's basket in the visitor's own browser, one per store, so a reload or
   coming back later finds it again. Only what he chose is kept (product ids, sizes and how many), never a price: the
   basket is always priced from the store as it is now, and the server prices the order again anyway. This is the
   visitor's own data, not the store's: nothing of the store itself is read from this browser (see visitorStore.ts). */

/* a basket left this long is not brought back (the store has likely changed a lot since) */
const KEEP_DAYS = 30;

/** Where one store's basket is kept in this browser */
export const basketStorageKey = (slug: string) => `bastah-cart:${slug.trim().toLowerCase()}`;

/* The kept basket as written: { at, items: { "<id>", "<id>|<size>", "<id>~<colour>|<size>" (basketKeys.ts): qty } } */
function readItems(key: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(pageLocal.getItem(key) ?? "null") as { at?: unknown; items?: unknown } | null;
    if (!v || typeof v !== "object" || !v.items || typeof v.items !== "object" || Array.isArray(v.items)) return null;
    if (typeof v.at !== "number" || Date.now() - v.at > KEEP_DAYS * 86_400_000) return null;
    return v.items as Record<string, unknown>;
  } catch {
    /* storage turned off (private mode) or a damaged entry: an empty basket */
    return null;
  }
}

/** The kept basket, checked against the store's products now: a product gone, hidden, with no price, sold out or in a
    size it no longer has is left out, and quantities are cut to the stock and the order limits (the same rules as
    placing the order, safeOrder.ts priceCart). `lost`: each line that could not be kept as it was (gone, sold out, or
    cut to the stock), so the cart can say which and why (Cart.tsx LostLine). */
export function readBasket(key: string, products: StoreProduct[]): { qty: Record<string, number>; lost: LostLine[] } {
  const items = key ? readItems(key) : null;
  if (!items) return { qty: {}, lost: [] };
  const lines = Object.entries(items).map(([k, qty]) => ({ ...basketParts(k), qty }));
  const out: Record<string, number> = {};
  for (const it of priceCart(lines, products).items) out[basketKey(it.id, it.size, it.colour?.id)] = it.qty;
  const lost: LostLine[] = [];
  for (const l of lines) {
    const was = typeof l.qty === "number" && Number.isFinite(l.qty) ? Math.floor(l.qty) : 0;
    if (was <= 0) continue;
    const p = products.find((x) => String(x.id) === l.id);
    /* a product in sizes is kept by size; any other one by its id alone (priceCart does the same) */
    const colour = p?.colours?.find((c) => c.id === l.colour);
    const now = out[basketKey(Number(l.id), p?.sizes?.length ? sizeOf(p.sizes, l.size)?.name ?? l.size : undefined, colour?.id)] ?? 0;
    if (now < was) lost.push({ name: p?.name ?? "", ...(p?.sizes?.length && l.size ? { size: l.size } : {}), ...(colour ? { colour: { ar: colour.ar, en: colour.en } } : {}), qty: now });
  }
  return { qty: out, lost };
}

/** The basket another tab of this browser just wrote, as it wrote it: that tab may know products, sizes and stock this
    older page has not read yet, so nothing is taken out by this page's own (it only shows the lines it knows) */
export function basketAsWritten(key: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(readItems(key) ?? {})) if (productId(basketParts(k).id) !== null && typeof n === "number" && cartQty(n, UNLIMITED_STOCK) === n && Object.keys(out).length < ORDER_LIMITS.lines) out[k] = n;
  return out;
}

/** Keeps the basket (an empty one is removed). Unchanged items are not written again, so another tab of the same
    store that follows this one never answers with a write of its own. */
export function writeBasket(key: string, qty: Record<string, number>) {
  if (!key) return;
  try {
    const items = Object.fromEntries(Object.entries(qty).filter(([, n]) => n > 0));
    if (!Object.keys(items).length) return void pageLocal.removeItem(key);
    const old = readItems(key);
    if (old && JSON.stringify(old) === JSON.stringify(items)) return;
    pageLocal.setItem(key, JSON.stringify({ at: Date.now(), items }));
  } catch {
    /* storage full or turned off: the basket still works until the page is left */
  }
}

/** The basket with the lines of a cart brought back by a reminder's link (server/storeCarts.ts cartFromLink) added:
    each line at least as many as the cart had, all of it checked against the store's products now (priceCart: gone or
    sold out products left out, quantities cut to the stock). `back`: how many lines of the cart could be kept. */
export function withRestored(qty: Record<string, number>, lines: unknown, products: StoreProduct[]): { qty: Record<string, number>; back: number } {
  const restored = priceCart(Array.isArray(lines) ? (lines as { id: unknown; qty: unknown; size?: unknown; colour?: unknown }[]) : [], products).items;
  const merged: Record<string, number> = { ...qty };
  for (const it of restored) {
    const k = basketKey(it.id, it.size, it.colour?.id);
    merged[k] = Math.max(merged[k] ?? 0, it.qty);
  }
  const all = Object.entries(merged).map(([k, n]) => ({ ...basketParts(k), qty: n }));
  const out: Record<string, number> = {};
  for (const it of priceCart(all, products).items) out[basketKey(it.id, it.size, it.colour?.id)] = it.qty;
  return { qty: out, back: restored.length };
}
