import { hasExactly, same } from "./item";
import { isKind, isList, KINDS, ONE, type Fields, type One, type OneKind } from "./kinds";
import { isObj } from "../isObj";

/* "Do this change on this value", for the kinds a store has one of (a list's items: ops.ts): the same for the server
   (server/store/change.ts), the tour and the guest's store (backend.ts) and what a page shows before its answer
   (memory.ts). Nothing here asks or keeps anything.

   A change names what the merchant saw (`was`) and what he made of it (`set`), only for the fields he changed. A field
   that is still as he saw it is set; one that is already what he wants is left; one that is anything else was changed
   by somebody else meanwhile, and nothing of the change is done. */

export type Change<K extends OneKind = OneKind> = { op: "set"; kind: K; id: string; was: Fields<K>; set: Fields<K> };

/* A field whose value is not one for it ("abc" for the goal): the kind would read it as if nothing was there, and what is
   saved would be lost. Empty on purpose is no such thing. */
function wrongValue(kind: OneKind, set: Record<string, unknown>): boolean {
  const none = KINDS[kind].read(null) as Record<string, unknown>;
  const read = KINDS[kind].read({ ...none, ...set }) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v);
  return Object.keys(set).some((f) => same(read[f], none[f]) && set[f] != null && text(set[f]) !== "" && !same(text(set[f]), text(none[f])));
}

/** A change as it was sent, or null when it is not one: an unknown kind, a part too many, a field a page may not set, a
    value that is not one for its field, a field without what he saw in it */
export function readChange(v: unknown): Change | null {
  if (!isObj(v) || !hasExactly(v, ["op", "kind", "id", "was", "set"]) || v.op !== "set" || !isKind(v.kind) || isList(v.kind) || v.id !== ONE || !isObj(v.was) || !isObj(v.set)) return null;
  const fields: readonly string[] = KINDS[v.kind].fields;
  const named = Object.keys(v.set);
  const seen = Object.keys(v.was);
  if (!named.length || named.length !== seen.length || named.some((f) => !fields.includes(f) || !Object.hasOwn(v.was as object, f)) || wrongValue(v.kind, v.set)) return null;
  return { op: "set", kind: v.kind, id: ONE, was: v.was as Fields, set: v.set as Fields };
}

/** The value with these fields set, each checked as the kind reads it */
export const withFields = <K extends OneKind>(kind: K, value: One[K], set: Fields<K>): One[K] => KINDS[kind].read({ ...value, ...set });

/** The change done on `value`: the new value (the same one when there was nothing left to do), or "changed" */
export function applyChange<K extends OneKind>(value: One[K], c: Change<K>): One[K] | "changed" {
  /* what he wants, as it would be kept: a space too many is no difference */
  const next = withFields(c.kind, value, c.set);
  const left = (Object.keys(c.set) as (keyof One[K])[]).filter((f) => !same(value[f], next[f]));
  if (left.some((f) => !same(value[f], c.was[f]))) return "changed";
  return left.length ? next : value;
}

/** A form's value after its change met a newer one ("changed"): what he changed since `was` stays, the rest is as it is
    `now`, so his next save sends only his own fields again */
export function onTop<K extends OneKind>(kind: K, was: One[K], mine: One[K], now: One[K]): One[K] {
  const his = changed(kind, was, mine);
  return his ? { ...now, ...his.set } : now;
}

/** The fields of `now` that are not as in `was`, both ways: the change a form sends */
export function changed<K extends OneKind>(kind: K, was: One[K], now: One[K]): { was: Fields<K>; set: Fields<K> } | null {
  const fields = (KINDS[kind].fields as readonly (keyof One[K])[]).filter((f) => !same(was[f], now[f]));
  const pick = (v: One[K]) => Object.fromEntries(fields.map((f) => [f, v[f] ?? null])) as Fields<K>;
  return fields.length ? { was: pick(was), set: pick(now) } : null;
}
