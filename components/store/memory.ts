import { useEffect, useSyncExternalStore } from "react";
import { onAccountChange, onTourWritten } from "../accountChange";
import { storageEventIs } from "../demoSandbox";
import { onServer } from "../merchantApi";
import { DESIGN_KEPT, SAVE_REFUSED, waitingKeys } from "../serverSync";
import { changed } from "./apply";
import { backend, closeHere, type Outcome, type Read } from "./backend";
import { KIND_KEYS, KIND_NAMES, KINDS, ONE, type Fields, type OneKind as Kind, type One as Kinds } from "./kinds";

/* THE STORE'S VALUES AS THE PAGES HAVE THEM: what the server last said, in this page's memory only. Nothing here is kept
   in the browser, and nothing is ever sent later by itself: a change is sent when he makes it, and its answer says what
   became of it.

     const goal = useKind("goal");                       // goal.state, goal.value; goal.going: a change on its way
     const r = await change("goal", goal.value, { amount: 2500 });

   A page draws its placeholder until `state` is "ready"; "failed" has reload(), and is asked again by itself. */

export type Slot<K extends Kind = Kind> = {
  state: "loading" | "ready" | "failed";
  /** as the server has it; its defaults until it is "ready" */
  value: Kinds[K];
  /** what a change on its way sets, for a control that shows it at once */
  going: Fields<K> | null;
};
type Slots = { [K in Kind]: Slot<K> };

const empty = () => Object.fromEntries(KIND_NAMES.map((k) => [k, { state: "loading", value: KINDS[k].read(null), going: null }])) as unknown as Slots;
const START = empty();
let slots = START;
/* the number of the last change each value is from: an answer that took longer never puts an older one back */
let revs: Partial<Record<Kind, number>> = {};
/* goes up when the account changes: an answer asked for before belongs to the other one */
let turn = 0;
let loading: Promise<void> | null = null;
let readAt = 0;
const queue = new Map<Kind, Promise<Outcome>>();
/* what each change still waiting sets, in their order */
const sent = new Map<Kind, object[]>();
function showGoing(k: Kind, sets: object[]) {
  sent.set(k, sets);
  set(k, { going: sets.length ? Object.assign({}, ...sets) : null });
}
const listeners = new Set<() => void>();

function set<K extends Kind>(k: K, part: Partial<Slot<K>>) {
  slots = { ...slots, [k]: { ...slots[k], ...part } };
}
const tell = () => listeners.forEach((l) => l());

/* Everything here goes, as in a page just opened: another account, or the tour written again */
function forget() {
  turn++;
  loading = null;
  revs = {};
  queue.clear();
  sent.clear();
  firstDesignWaits = false;
  slots = START;
}

/* closed here by his first design, which the server may not have yet: until then it would say the store is open */
let firstDesignWaits = false;

function take(read: Read | undefined) {
  if (!read) return;
  if (firstDesignWaits && !waitingKeys().has("seen-storefront")) firstDesignWaits = false;
  for (const k of KIND_NAMES) {
    const value = read.values[k];
    if (!value || read.rev < (revs[k] ?? 0) || (k === "pause" && firstDesignWaits)) continue;
    revs[k] = read.rev;
    set(k, { state: "ready", value });
  }
}

/* what could not be read the first time is asked again by itself while a page waits for it, less and less often */
const RETRY_MS = 5_000;
const RETRY_MOST_MS = 60_000;
let retry: ReturnType<typeof setTimeout> | null = null;
let tries = 0;
function retryLater() {
  if (retry) clearTimeout(retry);
  retry = null;
  if (!KIND_NAMES.some((k) => slots[k].state === "failed")) return void (tries = 0);
  retry = setTimeout(() => listeners.size && void reload(), Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** tries++));
}

/** Asks for the store's values again. The ones shown stay while it asks, and when it can't be reached. */
export function reload(): Promise<void> {
  const mine = turn;
  return (loading ??= (async () => {
    const read = await backend().read();
    if (mine !== turn) return;
    loading = null;
    readAt = Date.now();
    if (read) take(read);
    else for (const k of KIND_NAMES) if (slots[k].state === "loading") set(k, { state: "failed" });
    retryLater();
    tell();
  })());
}

/* Other tabs of this browser are told which kinds changed (their names only), and ask for them */
let others: BroadcastChannel | null = null;
/* coming back to the tab asks again, at most this often */
const FRESH_MS = 30_000;
let watching = false;
function watch() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  onAccountChange(() => {
    forget();
    tell();
    if (listeners.size) void reload();
  });
  onTourWritten(forget);
  if (typeof BroadcastChannel !== "undefined") {
    others = new BroadcastChannel("bastah-store");
    others.onmessage = () => void (onServer() && again());
  }
  window.addEventListener(DESIGN_KEPT, () => void again());
  window.addEventListener("online", () => listeners.size && void reload());
  /* a guest's store is this browser's own */
  window.addEventListener("storage", (e) => !onServer() && storageEventIs(e, ...KIND_KEYS) && void again());
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && listeners.size && Date.now() - readAt > FRESH_MS && void reload());
}
/* after a change made elsewhere: an ask already on its way may have been answered before it */
const again = async () => {
  await loading;
  await reload();
};

const subscribe = (l: () => void) => {
  watch();
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** One of the store's values, asked for when the first page needs it */
export function useKind<K extends Kind>(kind: K): Slot<K> {
  const slot = useSyncExternalStore(subscribe, () => slots[kind], () => START[kind]);
  useEffect(() => {
    if (slots[kind].state !== "ready") void reload();
  }, [kind]);
  return slot as Slot<K>;
}

/** The value now, outside a page's drawing; null until it is known */
export const kindNow = <K extends Kind>(kind: K): Kinds[K] | null => (slots[kind].state === "ready" ? (slots[kind].value as Kinds[K]) : null);

/** Sends what he changed between `saw` and `now` (the fields that differ, nothing else), after a change of the same kind
    still on its way. It never throws. */
export function change<K extends Kind>(kind: K, saw: Kinds[K], now: Kinds[K]): Promise<Outcome> {
  const diff = changed(kind, saw, now);
  if (!diff) return Promise.resolve({ result: "ok" });
  watch();
  const mine = turn;
  const job = (queue.get(kind) ?? Promise.resolve()).then(async (): Promise<Outcome> => {
    if (mine !== turn) return { result: "refused" };
    const { outcome, read } = await backend().change({ op: "set", kind, id: ONE, ...diff });
    /* signed out, or another account, meanwhile */
    if (mine !== turn) return { result: "refused" };
    take(read);
    showGoing(kind, (sent.get(kind) ?? []).filter((x) => x !== diff.set));
    tell();
    if (outcome.result === "ok") others?.postMessage([kind]);
    /* kept, but a picture it names is gone from the server: said (SaveNotice.tsx), and the same file chosen again is sent */
    if (outcome.result === "ok" && outcome.gone?.length) {
      const { gone } = outcome;
      window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "picture-gone" }));
      void import("../media").then((m) => m.forgetSent(gone));
    }
    return outcome;
  });
  queue.set(kind, job);
  showGoing(kind, [...(sent.get(kind) ?? []), diff.set]);
  tell();
  return job;
}

/** The change of this kind still on its way, for a page opened again meanwhile that shows what became of it */
export const onItsWay = (kind: Kind): Promise<Outcome> | null => (slots[kind].going ? queue.get(kind) ?? null : null);

/** What an Undo made of a change says (undo.ts) */
export const undone = (o: Outcome): boolean | "offline" | "refused" => (o.result === "ok" ? true : o.result === "changed" ? false : o.result);

/** The design is saved for the first time (Designer.tsx): the store is closed until he opens it, shown so at once. For a
    real store the server says so itself, once it kept the design (DESIGN_KEPT). */
export function closedByFirstDesign() {
  closeHere();
  firstDesignWaits = true;
  set("pause", { state: "ready", value: { on: true, ready: true } });
  tell();
}
