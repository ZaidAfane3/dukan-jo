/* The next batch of a Diwan list ("Load more", ui.tsx useMore). Plain TypeScript, so its rule is tested by itself. */

/** A row's identity in a list (its id or number, and its kind where two kinds share numbers: Payments) */
export const rowKey = (r: unknown): string | null => {
  const o = r as Record<string, unknown> | null;
  const id = o && typeof o === "object" ? o.id ?? o.number : undefined;
  return typeof id === "string" || typeof id === "number" ? `${String(o?.kind ?? "")}|${id}` : null;
};

/** The batch `next` asks for. A list read by page number (`page=3`) moves up when a row above leaves it (a store paid, a
    ticket closed), and the rows that moved into the pages already shown would never be seen: so the page before is read
    again too, and the ones before that while a page holds none of the `shown` rows, and what was missed comes first.
    `ask`: reads one query, "signin" or null (failed) given on as they are. */
export async function moreRows<T extends { rows: unknown[] }>(ask: (query: string) => Promise<T | null | "signin">, next: string, shown: unknown[]): Promise<T | null | "signin"> {
  const got = await ask(next);
  const page = Number(/^page=(\d+)$/.exec(next)?.[1] ?? 0);
  if (!got || got === "signin" || page < 2) return got;
  const known = new Set(shown.map(rowKey));
  const seen = (r: unknown) => known.has(rowKey(r));
  let rows = got.rows;
  for (let p = page - 1; p >= 1; p--) {
    const back = await ask(`page=${p}`);
    if (!back || back === "signin") return back;
    rows = [...back.rows.filter((r) => rowKey(r) !== null && !seen(r)), ...rows];
    if (back.rows.some(seen)) break;
  }
  /* each once: a row can move between two reads */
  const once = new Set<string>();
  rows = rows.filter((r) => {
    const k = rowKey(r);
    return k === null || (!once.has(k) && !!once.add(k));
  });
  return { ...got, rows };
}
