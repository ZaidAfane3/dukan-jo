/* A product's id is never given twice. Orders keep the id of each product they sold, and the reports find the product (its
   cost, its current name after a rename) by that id; if a product deleted for good gave its id to a new one, old sales
   would count with the new product's cost and name. So the highest id ever given is kept with the store, by the server
   (store/products.ts), and ids already in orders are never handed out again either. */
export const PRODUCT_LAST_ID = "seen-product-last-id";
