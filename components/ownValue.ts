/** The value a fixed table holds for a key that came from a request (a sort name in the address, say), or undefined.
    Only the table's own keys count: a plain lookup (TABLE[key]) also finds what every object inherits, so ?sort=constructor
    gave a function's text, which went into the SQL as an ORDER BY and failed (a 503 instead of the usual order). */
export function ownValue<T>(table: Readonly<Record<string, T>>, key: string | null | undefined): T | undefined {
  return key != null && Object.hasOwn(table, key) ? table[key] : undefined;
}
