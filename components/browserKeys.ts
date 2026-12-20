/* The keys a browser keeps for itself, shared by every account signed in on it: Bastah's own (the platform settings
   copy, the sample tracking card's steps, the Delivery page's folded sections, ...), the old Dukkan names still in use,
   and Saad's private copies. They are never kept per account (components/demoSandbox.ts), never sent to the store's
   copy on the server, and the server refuses them (app/api/store/route.ts okKey). A new browser-only key starts with
   "bastah-". */
export const BROWSER_ONLY_PREFIXES = ["bastah-", "dukkan-", "saad-"] as const;

/** The key is this browser's own (shared between accounts), never a store's data */
export const browserOnlyKey = (k: string): boolean => BROWSER_ONLY_PREFIXES.some((p) => k.startsWith(p));
