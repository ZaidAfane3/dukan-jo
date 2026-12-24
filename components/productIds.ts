/* A product's id is never given twice. Orders keep the id of each product they sold, and the reports find the product (its
   cost, its current name after a rename) by that id; if a product deleted for good gave its id to a new one, old sales
   would count with the new product's cost and name. So the highest id ever given is kept with the store ("seen-" keys
   are saved with the account). */

export const PRODUCT_LAST_ID = "seen-product-last-id";

/** The id for a new product: above every product saved (in the bin too) and every id given before. Remembered, so
    deleting the newest product for good never frees its id. */
export function nextProductId(items: { id: number }[]): number {
  let last = 0;
  try {
    last = Number(localStorage.getItem(PRODUCT_LAST_ID)) || 0;
  } catch {
    /* storage blocked: the products still keep it above every id in use */
  }
  const id = Math.max(last, ...items.map((x) => x.id), 0) + 1;
  try {
    localStorage.setItem(PRODUCT_LAST_ID, String(id));
  } catch {
    /* storage blocked */
  }
  return id;
}
