import { createHash, timingSafeEqual } from "node:crypto";

/** How a token a browser holds is kept in the database (sign-ins, sign-ups, password resets): only its SHA-256, so a
    leaked database can't be used to sign in. The return page's links have their own (server/returns.ts). */
export const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");

/** Two hashes compared in the same time whether they differ early or late */
export const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
