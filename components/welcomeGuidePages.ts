/** The pages of the welcome guide (welcomeGuideState.ts), in the side menu's order. `key`: the menu's own. Read by the server too. */
export const GUIDE_PAGES = [
  { key: "home", href: "/dashboard" },
  { key: "orders", href: "/orders" },
  { key: "products", href: "/products" },
  { key: "wallet", href: "/wallet" },
  { key: "marketing", href: "/marketing/discounts" },
  { key: "store", href: "/store-design" },
  { key: "pages", href: "/pages" },
  { key: "reports", href: "/reports" },
  { key: "settings", href: "/settings" },
] as const;
export type GuideKey = (typeof GUIDE_PAGES)[number]["key"];
export type GuideEnd = "done" | "skip";

/** The step an address is, from 1 (0: none; with a query something of its own is opening there) */
export const stepAt = (path: string, search = "") => (search ? 0 : GUIDE_PAGES.findIndex((p) => p.href === path) + 1);
