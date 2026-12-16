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
