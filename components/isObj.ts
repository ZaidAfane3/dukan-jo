/** A plain object: not a list, not null */
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** `v` when it is one, else null */
export const objOf = (v: unknown): Record<string, unknown> | null => (isObj(v) ? v : null);
