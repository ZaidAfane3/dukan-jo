import type { SellWhy } from "@/components/sellWhy";
import type { SellNeed } from "@/components/safeOrder";
import type { PoolClient } from "pg";

/* What the rules of one save share (server/store/save.ts runs them, in its order). A rule changes the save in place: an
   entry's value, or takes the entry out; what the page must know goes in `rewritten`, `refused`, `stale` or `planHeld`. */

/** One key of a save with its value */
export type Entry = [key: string, value: string];
/** the save's own connection, inside its transaction */
export type Client = PoolClient;

export type Save = {
  /** whose store */
  a: { id: string };
  /** what is saved and removed, as the rules leave it */
  set: Entry[];
  remove: string[];
  /** every key as it was sent, also one a rule took out of `set` since (the same entry: a changed value shows here too) */
  sent: ReadonlyMap<string, Entry>;
  /** the version each of these keys was made from, as the page named it (rules/lists.ts) */
  base: Record<string, string>;
  /** the lists sent by a page that never saw the server's (rules/lists.ts) */
  unseen: Entry[];
  /** each key the server changed from what the browser sent, sent back for it to keep */
  rewritten: Record<string, string>;
  /** keys not kept, with the server's copy for the page to put back */
  refused: Record<string, { result: "theme-not-bought"; theme: string; value: string | null } | { result: "not-ready"; missing: SellNeed[]; why: SellWhy; value: string | null } | { result: "slug-taken" }>;
  /** keys changed on the server since the page's copy, as they are now, for the page to merge or take */
  stale: Record<string, { value: string | null; v: string }>;
  /** what his plan did not let in (server/plans.ts), said by the page (SaveNotice.tsx): how many products went to the bin,
      a next-order coupon kept off, a background video not kept. The rest of the save is kept. */
  planHeld: { products?: number; limit?: number; nextOrder?: true; backgroundVideo?: true };
  /** his own courier's phone in the setup as saved before this save, read under the save lock (rules/live.ts); undefined
      until read: then no proof is handed over (rules/setup.ts) */
  courierBefore?: string | null;
};

/** A save not made, and what it answers: nothing of it is kept */
export type Refusal = { status: 400 | 409 | 413; body: Record<string, unknown>; /** still run handOver (rules/setup.ts) */ handOver?: true };
export type Outcome = { status: 200; body: Record<string, unknown> } | Refusal;

/** The longest one value may be (3 MB: components/listMerge.ts VALUE_MAX) */
export { VALUE_MAX as MAX_VALUE } from "@/components/listMerge";
export const tooBig = (key: string): Refusal => ({ status: 413, body: { result: "too-big", key } });

/** Every key the save still changes, saved or removed */
export const touchedKeys = (s: Pick<Save, "set" | "remove">): string[] => [...s.set.map(([k]) => k), ...s.remove];

/** A saved value read as JSON: null when there is none or it can't be read */
export const parsed = (v: string | null): unknown => {
  if (v === null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};
