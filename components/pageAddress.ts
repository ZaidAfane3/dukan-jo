/* A store page's readable address (owner, 17 Dec 2026): /<store>?page=about instead of /<store>?page=17. Optional, one
   per page, set on the page's editor (InfoPages.tsx); unique in its store; the same in both languages (Latin letters,
   digits and dashes, so a link reads the same in any browser). The page's number keeps working for ever: old links,
   links a page's own blocks keep (page:<id>) and everything inside the store still go by the number; only the address
   shown, shared and given to search engines (app/[slug]/page.tsx canonical) uses the readable one when there is one.
   Plain functions, shared by the server (safeDesign.ts sanitizePages) and the browser. */

export const PAGE_ADDRESS_MAX = 40;

/* words the store's own addresses use or may use (its parts and its address's other questions), never a page's */
const RESERVED = new Set([
  "home", "cart", "checkout", "account", "search", "category", "categories", "product", "products", "page", "pages", "p", "q",
  "lang", "en", "ar", "api", "media", "admin", "login", "signin", "signup", "orders", "order", "track", "new", "edit", "bastah",
]);

/** What he types, as he types it: lower case Latin letters, digits and dashes (a space becomes a dash) */
export const typedPageAddress = (v: string): string =>
  v.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-").slice(0, PAGE_ADDRESS_MAX);

/** The address as it is kept: what he typed without dashes at its ends ("" for none) */
export const keptPageAddress = (v: string): string => typedPageAddress(v).replace(/^-+|-+$/g, "");

export type PageAddressProblem = "short" | "digits" | "reserved" | "taken";

/** Why an address can't be this page's, or null when it can (an empty one: none, the page keeps its number) */
export function pageAddressProblem(a: string, pages: readonly { id: number; address?: string }[], id: number | "new"): PageAddressProblem | null {
  if (!a) return null;
  if (a.length < 2) return "short";
  /* numbers alone are pages' numbers */
  if (/^\d+$/.test(a)) return "digits";
  if (RESERVED.has(a)) return "reserved";
  if (pages.some((p) => p.id !== id && p.address === a)) return "taken";
  return null;
}

/** A kept address that is well-formed (the server checks what a page brings: sanitizePages) */
export const isPageAddress = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 2 && v.length <= PAGE_ADDRESS_MAX && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(v) && !/^\d+$/.test(v) && !RESERVED.has(v);

/** What follows ?page= in a page's link: its readable address when it has one, else its number */
export const pageParam = (p: { id: number; address?: string }): string => p.address || String(p.id);

/* A page whose address he changed keeps its old ones (`was`, newest first, up to PAGE_ADDRESSES_KEPT), so a link
   shared before still opens it: the store's address sends it on to the page's address now (middleware.ts, a 301), and
   the store reads it as that page too. An address another page has now is that page's (its own address always wins). */
export const PAGE_ADDRESSES_KEPT = 10;
type Addressed = { id: number; address?: string; was?: readonly string[] };

/** The old addresses a page keeps after a save that gives it address `next` (its address before: `prev`, its old ones:
    `was`): the address it leaves goes first; the one it takes again is no longer an old one */
export function keptOldAddresses(prev: string | undefined, next: string, was: readonly string[] = []): string[] {
  const list = [...(prev && prev !== next ? [prev] : []), ...was].filter((a, i, all) => a !== next && all.indexOf(a) === i);
  return list.slice(0, PAGE_ADDRESSES_KEPT);
}

/** The page a ?page= value names: a number as it is (whether or not the store has that page: the caller checks), or the
    id of the page with that readable address (else the page that had it before: `was`). Null when it is neither. */
export function pageIdOfParam(v: string | null | undefined, pages: readonly Addressed[]): number | null {
  if (!v) return null;
  if (/^-?\d{1,15}$/.test(v)) return Number(v);
  const a = v.toLowerCase();
  return (pages.find((p) => p.address === a) ?? pages.find((p) => p.was?.includes(a)))?.id ?? null;
}

/** What a ?page= value of the public store's address opens among the pages customers can open (`pages`): one of them
    (by its number or its address), one of them by an address it had before (`to`: what its link says now, for the
    redirect), or nothing (a page deleted, hidden or never made: the store's "not found", with a 404) */
export function pageAtParam(v: string, pages: readonly Addressed[]): { kind: "page"; id: number } | { kind: "moved"; id: number; to: string } | { kind: "none" } {
  const id = pageIdOfParam(v, pages);
  const p = id === null ? undefined : pages.find((x) => x.id === id);
  if (!p) return { kind: "none" };
  const a = v.toLowerCase();
  if (!/^-?\d{1,15}$/.test(v) && p.address !== a) return { kind: "moved", id: p.id, to: pageParam(p) };
  return { kind: "page", id: p.id };
}
