import { demoActive, signedInAs } from "../demoSandbox";
import { keysIn } from "../pageStorage";
import { same } from "./item";
import { isObj } from "../isObj";

/* UNSENT WORK: what he made and Bastah's server could not take (no connection, too big, the page closing), kept in this
   browser. The designer writes it at once, and offers it when he comes back, as work not saved yet. It is never sent by
   itself: nothing here sends, and only his own Save does.

   It is one account's ("bastah-unsent:<email>"): only the key of the account signed in is ever read, so another account in
   this browser never sees it. The tour and a guest keep none: their store is in this browser already. */

export const UNSENT = "bastah-unsent:";

/** `v`: the version of what he worked on (the draft's, or the product's as he opened it). `value` null: he threw the work
    of that version away, and the server has not heard of it yet. */
export type Unsent = { v: string; value: unknown };

const place = (): string | null => {
  const who = demoActive() ? null : signedInAs();
  return who ? UNSENT + who : null;
};

/* all of this account's (or of the one this key names), by what each is of ("design", "product:12") */
function all(key = place()): Record<string, Unsent> {
  try {
    const saved: unknown = key ? JSON.parse(window.localStorage.getItem(key) ?? "null") : null;
    if (!isObj(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter((e): e is [string, Unsent] => isObj(e[1]) && typeof e[1].v === "string" && Object.hasOwn(e[1], "value")));
  } catch {
    /* broken, or storage blocked */
    return {};
  }
}

function write(list: Record<string, Unsent>): boolean {
  const key = place();
  if (!key) return false;
  try {
    if (Object.keys(list).length) window.localStorage.setItem(key, JSON.stringify(list));
    else window.localStorage.removeItem(key);
    return true;
  } catch {
    /* no room: what was kept before stays */
    return false;
  }
}

/** Keeps his work on `item`, at once. False: it is not kept (no room in the browser, or nobody signed in). */
export const keepUnsent = (item: string, v: string, value: unknown): boolean => write({ ...all(), [item]: { v, value } });

/** His unsent work on `item`, for the page to offer, or null. `saved`: what is saved of it already; a copy that says the
    same as one of them is taken away unseen. */
export function unsentWork(item: string, saved: readonly unknown[] = []): Unsent | null {
  const list = all();
  const mine = Object.hasOwn(list, item) ? list[item] : null;
  if (!mine || !saved.some((x) => same(x, mine.value))) return mine;
  dropUnsent(item);
  return null;
}

/** He saved it, or said no */
export function dropUnsent(item: string): void {
  const { [item]: gone, ...rest } = all();
  if (gone) write(rest);
}

/** Asked before his work is sent; to be run once it is kept there. Work written here after that stays: it is newer (another
    tab took over while he typed on: oneTab.ts). `all`: he made nothing since, so whatever is here is older, and goes. */
export function dropOnceKept(item: string): (all?: boolean) => void {
  const before = unsentWork(item);
  return (all) => {
    if (all || (before && same(unsentWork(item), before))) dropUnsent(item);
  };
}

/** Whether this account has unsent work here: a log out takes it away, so it asks first */
export const hasUnsent = (key?: string): boolean => Object.values(all(key)).some((x) => x.value !== null);

/** The same once he was signed out: this browser keeps only the last account's (forgetAccount.ts) */
export function unsentLeft(): boolean {
  try {
    return keysIn(window.localStorage).some((k) => k.startsWith(UNSENT) && hasUnsent(k));
  } catch {
    return false;
  }
}
