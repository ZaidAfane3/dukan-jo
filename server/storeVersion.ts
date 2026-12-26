import { createHash } from "node:crypto";

/* The version of a saved value: a short hash of it, as the browser was given it. A page that has this version already is
   not sent the value again (app/api/store/kinds), and a change says which version of a design it was made on, so one
   changed since is not written over (components/store/design.ts). */
export const valueVersion = (value: string): string => createHash("sha256").update(value).digest("base64url").slice(0, 22);
