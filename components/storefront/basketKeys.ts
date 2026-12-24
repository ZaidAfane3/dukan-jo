import { sizeOf } from "../safeOrder";
import type { StoreProduct } from "./useStoreData";

/* The basket's entry of one product (StorefrontTheme's qty, the kept basket in visitorBasket.ts): its id, "id|size" for
   one size of a product in sizes, "id~colour" for one colour of a product in colours, "id~colour|size" for both. The id
   is digits and a colour's id small letters and digits, so "~" and the first "|" split them; a size whose name has a bar
   ("S|M") stays whole. */

/** The basket's entry for a product, one size and one colour of it */
export const basketKey = (id: number, size?: string | null, colour?: string | null) => `${id}${colour ? `~${colour}` : ""}${size ? `|${size}` : ""}`;

/** The product id, the size and the colour id a basket entry names */
export function basketParts(key: string): { id: string; size?: string; colour?: string } {
  const bar = key.indexOf("|");
  const head = bar < 0 ? key : key.slice(0, bar);
  const size = bar < 0 ? "" : key.slice(bar + 1);
  const t = head.indexOf("~");
  const id = t < 0 ? head : head.slice(0, t);
  const colour = t < 0 ? "" : head.slice(t + 1);
  return { id, ...(size ? { size } : {}), ...(colour ? { colour } : {}) };
}

/** The basket once an order is in: only what was ordered goes, by amount too, so anything added while the order was being
    sent stays. A line the order holds without its colour or size (the server no longer sells it by one) is taken from
    that product's own entries. `sent`: the lines as this page sent them: one the order has in a size the merchant renamed
    since is still in the basket under its old name. The same object when nothing goes. */
type Ordered = { id: number; qty: number; size?: string; colour?: string | { id: string } };
export function withoutOrdered(basket: Record<string, number>, ordered: readonly Ordered[], sent: readonly Ordered[] = []): Record<string, number> {
  const next = { ...basket };
  let changed = false;
  const colourOf = (x: Ordered) => (typeof x.colour === "string" ? x.colour : x.colour?.id);
  const keyOf = (x: Ordered) => basketKey(x.id, x.size, colourOf(x));
  const has = new Set(ordered.map(keyOf));
  const old = sent.filter((x) => !has.has(keyOf(x)));
  for (const it of ordered) {
    const colour = colourOf(it);
    const own = keyOf(it);
    const at = own in next ? -1 : old.findIndex((x) => x.id === it.id && colourOf(x) === colour && x.qty === it.qty && keyOf(x) in next);
    const keys = own in next ? [own] : at >= 0 ? [keyOf(old.splice(at, 1)[0])] : Object.keys(next).filter((k) => {
      const p = basketParts(k);
      return p.id === String(it.id) && (!it.size || p.size === it.size) && (!colour || p.colour === colour);
    });
    let left = it.qty;
    for (const k of keys) {
      const take = Math.min(left, next[k]);
      if (take <= 0) continue;
      left -= take;
      changed = true;
      if (next[k] > take) next[k] -= take;
      else delete next[k];
    }
  }
  return changed ? next : basket;
}

/** How many of a product (of one size, of one colour) the store has: the colour's own stock (of that size) for a product
    in colours, the size's for a product in sizes, else the product's */
export function lineStock(p: StoreProduct, size?: string | null, colour?: string | null): number {
  if (p.colours?.length) {
    const c = p.colours.find((x) => x.id === colour);
    if (!c) return 0;
    if (p.sizes?.length) return size ? c.sizes?.[size] ?? 0 : c.quantity;
    return p.unlimited ? p.quantity : c.quantity;
  }
  return size ? p.sizes?.find((z) => z.name === size)?.quantity ?? 0 : p.quantity;
}

/** The basket after the store's products were read again: a size the merchant renamed meanwhile goes on under its name now
    (safeOrder sizeOf), so its line keeps its stock and its buttons. The same object when nothing is renamed. */
export function withSizesNow<T extends Record<string, number> | null>(basket: T, products: StoreProduct[]): T {
  if (!basket) return basket;
  let changed = false;
  const next: Record<string, number> = {};
  for (const [k, n] of Object.entries(basket)) {
    const { id, size, colour } = basketParts(k);
    const p = size ? products.find((x) => String(x.id) === id) : undefined;
    const now = p?.sizes?.length ? sizeOf(p.sizes, size)?.name : undefined;
    const key = now && now !== size ? basketKey(Number(id), now, colour) : k;
    if (key !== k) changed = true;
    next[key] = (next[key] ?? 0) + n;
  }
  return changed ? (next as T) : basket;
}
