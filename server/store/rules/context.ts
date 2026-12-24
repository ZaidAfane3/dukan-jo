import type { PoolClient } from "pg";

/* What the rules of a change share (server/store/change.ts runs them) */

/** the change's own connection, inside its transaction */
export type Client = PoolClient;

/** The longest one value may be: 3 MB, its pictures being files */
export const MAX_VALUE = 3_000_000;

/** A saved value read as JSON: null when there is none or it can't be read */
export const parsed = (v: string | null): unknown => {
  if (v === null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};
