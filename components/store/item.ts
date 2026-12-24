import type { ItemSet, ListRule, Row } from "./kinds";

/* ONE ITEM OF A LIST, with nothing of the tables. A step's own file (its list's rule, its own ops) takes these from here
   and only types from kinds.ts, apply.ts and ops.ts: those three import the step's file, and would not be ready yet. */

/** The longest one saved value may be, as text: 3 MB, its pictures being files */
export const MAX_VALUE = 3_000_000;

/** Two values that say the same, whatever the order of their parts (a missing part is the same as null) */
export function same(a: unknown, b: unknown): boolean {
  if (a === b || (a ?? null) === (b ?? null)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Row, b as Row];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

export const isObject = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);

/** Every one of these parts, and no other but the `maybe` ones */
export const hasExactly = (v: Row, parts: readonly string[], maybe: readonly string[] = []): boolean =>
  parts.every((p) => Object.hasOwn(v, p)) && Object.keys(v).every((p) => parts.includes(p) || maybe.includes(p));

/** What the id of something new looks like: made once by its form, so the same press sent again is the same thing */
export const TEMP_ID = /^n[a-z0-9]{8,20}$/;
export const tempId = (): string => "n" + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b % 36).toString(36)).join("");

type Item = { id: string | number };

/** `item` with these fields, checked as the list reads it. A null empties its field. Null when that is no item, or when
    the list would keep something else than what was sent (150 percent): never cut in silence. */
export function withSet<T extends Item>(rule: ListRule<T>, item: Row, set: Row): T | null {
  const emptied = (f: string) => Object.hasOwn(set, f) && set[f] == null;
  const next = rule.clean(Object.fromEntries(Object.entries({ ...item, ...set }).filter(([f]) => !emptied(f))));
  if (!next) return null;
  const kept = next as Row;
  /* an empty one the list does not write down is no loss */
  const empty = (v: unknown) => v === "" || v === false || (Array.isArray(v) && !v.length);
  return Object.keys(set).every((f) => emptied(f) || same(kept[f], set[f]) || (kept[f] === undefined && empty(set[f]))) ? next : null;
}

/** `was` and `set` name the same fields, and each group of them whole */
export function wholeGroups<T extends Item>(rule: ListRule<T>, was: Row, set: Row): boolean {
  const named = Object.keys(set);
  const known: string[] = rule.groups.flat();
  if (!named.length || named.length !== Object.keys(was).length || named.some((f) => !known.includes(f) || !Object.hasOwn(was, f))) return false;
  return rule.groups.every((g) => g.every((f) => Object.hasOwn(set, f)) || !g.some((f) => Object.hasOwn(set, f)));
}

/** For a step's own `set` too: the item with these fields, the same object when there is nothing to do. "changed": a
    field is neither as he saw it nor as he wants it. */
export function applySet<T extends Item>(rule: ListRule<T>, item: T, was: object, set: object): T | "changed" | "invalid" {
  const [saw, to, now] = [was as Row, set as Row, item as Row];
  if (!wholeGroups(rule, saw, to)) return "invalid";
  const next = withSet(rule, now, to);
  if (!next) return "invalid";
  const left = Object.keys(to).filter((f) => !same(now[f], (next as Row)[f]));
  if (left.some((f) => !same(now[f], saw[f]))) return "changed";
  return left.length ? next : item;
}

/** The groups in which `now` is not as `saw`, whole, both ways. An emptied field is a null: JSON drops what is undefined. */
export function groupsDiff<T extends Item>(rule: ListRule<T>, saw: T, now: T): ItemSet | null {
  const fields = rule.groups.filter((g) => g.some((f) => !same(saw[f], now[f]))).flat();
  const pick = (v: T) => Object.fromEntries(fields.map((f) => [f, v[f] ?? null]));
  return fields.length ? { was: pick(saw), set: pick(now) } : null;
}
