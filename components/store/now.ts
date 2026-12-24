import { EVERY_KIND, readKind, type Fields, type Kind, type Kinds, type OneKind } from "./kinds";

/* What this page has of the store's values, with no React in it: also for code the server draws with (there it is always
   empty). Only memory.ts writes here. */

export type Slot<K extends Kind = Kind> = {
  state: "loading" | "ready" | "failed";
  /** as the server has it; its defaults until it is "ready" */
  value: Kinds[K];
  /** `value` with the changes on their way that show at once */
  shown: Kinds[K];
  /** what the changes on their way set, for a value there is one of */
  going: K extends OneKind ? Fields<K> | null : null;
  /** the version it is from (null: not one the server gave) */
  v: string | null;
};
export type Slots = { readonly [K in Kind]: Slot<K> };

export const START = Object.fromEntries(
  EVERY_KIND.map((k) => {
    const none = readKind(k, null);
    return [k, { state: "loading", value: none, shown: none, going: null, v: null }];
  }),
) as unknown as Slots;
let slots = START;

export const slot = <K extends Kind>(k: K): Slot<K> => slots[k] as Slot<K>;
export function putSlot<K extends Kind>(k: K, part: Partial<Slot<K>>) {
  slots = { ...slots, [k]: { ...slots[k], ...part } };
}
export function clearSlots() {
  slots = START;
}

/** The value now, outside a page's drawing. Null: not known yet, never to be treated as empty. */
export const kindNow = <K extends Kind>(kind: K): Kinds[K] | null => (slot(kind).state === "ready" ? slot(kind).value : null);
