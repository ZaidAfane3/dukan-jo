import type { PoolClient } from "pg";

/* What the rules of a change share (server/store/change.ts runs them) */

/** the change's own connection, inside its transaction */
export type Client = PoolClient;
