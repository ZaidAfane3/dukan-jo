/* Reading what the database gives back: a saved value is JSON text, or null when there is none. */

/** A saved value read as JSON; null when there is none or it can't be read */
export function parsed(v: unknown): unknown {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/** A column as text, "" when it is empty */
export const text = (v: unknown) => (v == null ? "" : String(v));

/** A time as the pages get it, null when there is none */
export const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
