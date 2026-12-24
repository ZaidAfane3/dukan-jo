import { askEarly } from "./firstAnswers";
import type { Kind } from "./store/kinds";
import { readFirst } from "./store/memory";

/* What a dashboard page asks the server for as it opens. Its own code runs only after the bar's, seconds later on a slow
   phone, so these go with the check of the session (accounts.ts syncOnOpen) and the page finds the answers here or on
   their way. A page that is not in the list, or needs something else, asks by itself as always. */
const FIRST: Record<string, { kinds: readonly Kind[]; asks: readonly string[] }> = {
  "/dashboard": { kinds: ["setup", "orders", "products", "themes", "pages"], asks: ["/api/orders?all=1", "/api/visits", "/api/abandoned-carts?range=2"] },
  "/orders": { kinds: ["setup", "orders", "products"], asks: ["/api/orders?view=board"] },
  "/products": { kinds: ["setup", "products", "categories", "discounts", "pages", "themes"], asks: ["/api/instagram"] },
};

/** Asks for what the page at `path` needs, for the account signed in here */
export function askFirst(path: string): void {
  if (!Object.hasOwn(FIRST, path)) return;
  readFirst(FIRST[path].kinds);
  FIRST[path].asks.forEach(askEarly);
}
