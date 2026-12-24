/* Undo for the merchant's own changes (a product deleted, a coupon added, a page removed…). A page offers an undo right
   after the change; <UndoToast /> (mounted once by the dashboard bar) shows it with an "Undo" button for a few seconds,
   and Ctrl+Z (Cmd+Z on a Mac) runs it while it shows and for a while after.

   - The last few changes are kept (UNDO_KEEP), each one for UNDO_FOR after it was made, so Ctrl+Z can go back step by step.
     The one whose toast still shows is always kept, however long it stays (its time stops under the mouse and in a
     hidden tab): its button does what it says, or the note says why it can't.
   - A press while another undo is still running waits for it, then runs.
   - A change that waits for its toast (onSettle) ends once: undone, or final. Once final it can't be undone any more.
   - An undo goes through the same save as the change itself (the page's own list, saved like any edit).
   - An undo never overwrites something that changed since: it answers false and the merchant is told so.
   - A page drops its undos when it closes (dropUndos), since only it can put its list back. */

import { useSyncExternalStore } from "react";
import { onAccountChange } from "./accountChange";
import type { Lang } from "./content";

type Undone = boolean | void | "offline" | "failed" | "refused" | { why: (lang: Lang) => string };
export type UndoOffer = {
  /** what was done, in his language ("3 products moved to Deleted products") */
  label: (lang: Lang) => string;
  /** puts things back; false when it can't, because what it would put back changed since; "offline" when it could not
      reach the server, "failed" when the server had an error of its own (nothing changed, and it can be tried again); "refused" when the server did not accept it; `why` when it can't for a reason of its own */
  undo: () => Undone | Promise<Undone>;
  /** the page that made it, to drop its undos when that page closes */
  scope: string;
  /** the ids of what this change puts in the list (new or restored), for changeHeld */
  adds?: number[];
  /** called once when its toast goes away without an undo (countdown over, closed, replaced by a newer one, its page
      closed, or he signed out): the change is final now (a proof upload is sent to Bastah then), Ctrl+Z included */
  onSettle?: () => void;
};

/* undoing: Undo was pressed (running, or waiting for the one before it); dropped: its page closed meanwhile */
type Entry = UndoOffer & { id: number; at: number; undoing?: boolean; final?: boolean; dropped?: boolean };
export type UndoNote = { id: number; kind: "undone" | "changed" | "offline" | "failed" | "refused"; /* said instead of the kind's own words */ why?: (lang: Lang) => string };
type State = { toast: Entry | null; note: UndoNote | null };

/** how long the toast shows (the ring fills up in this time) */
export const UNDO_TOAST_MS = 6000;
/** how long Ctrl+Z can still undo a change after it was made */
export const UNDO_FOR = 30_000;
/** how many changes back Ctrl+Z can go */
const UNDO_KEEP = 5;

let stack: Entry[] = [];
let state: State = { toast: null, note: null };
let seq = 0;
/* the undos running or done, by id: a second press on the same button is the same undo */
const runs = new Map<number, Promise<boolean>>();
/* the changes whose Undo was pressed and has not ended */
const waiting = new Set<Entry>();
/* counts the changes of account (below): an undo that ends after one says nothing to the next account */
let account = 0;
/* the last undo started, until it ends */
let busy: Promise<boolean> | null = null;
/** its toast went without an undo: a change that waits for that is final now, once, and can't be undone any more. One
    being undone is decided when that ends. */
const settle = (e: Entry | null | undefined) => {
  if (!e?.onSettle || e.final || e.undoing) return;
  e.final = true;
  stack = stack.filter((x) => x.id !== e.id);
  try {
    e.onSettle();
  } catch {
    /* the page's own concern */
  }
};
const listeners = new Set<() => void>();

const emit = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const fresh = () => {
  const now = Date.now();
  stack = stack.filter((e) => e.id === state.toast?.id || now - e.at < UNDO_FOR);
  return stack;
};

/** Offers to undo a change just made. A new one takes the toast's place; the earlier ones can still be undone with Ctrl+Z.
    Answers its id (for undoShowing and hideUndo). */
export function offerUndo(o: UndoOffer): number {
  const e: Entry = { ...o, id: ++seq, at: Date.now() };
  /* the change could not even be kept in this browser: nothing was saved, so nothing says it was */
  if (!o.onSettle && Date.now() - notKeptAt < SAME_PRESS) return e.id;
  stack = [...fresh(), e].slice(-UNDO_KEEP);
  settle(state.toast);
  emit({ toast: e, note: null });
  return e.id;
}

/* a page offers its undo in the same press as the change and its save: this long apart at most */
const SAME_PRESS = 300;
/* the undos offered in the press at `at` go, with their "Saved" */
const dropPress = (at: number) => {
  const gone = (e: Entry) => !e.onSettle && !e.undoing && Math.abs(at - e.at) < SAME_PRESS;
  stack = stack.filter((e) => !gone(e));
  if (state.toast && gone(state.toast)) emit({ toast: null });
};
/** The server refused for good what was saved in the press at `at` (useSendSave.ts): nothing says it was saved */
export const changeRefused = (at: number) => dropPress(at);

let notKeptAt = 0;
/** This browser had no room to keep a change (serverSync.ts storageFull): the undo a page offered for it in the same
    press goes, with its "Saved" */
export function changeNotKept() {
  notKeptAt = Date.now();
  dropPress(notKeptAt);
}

/** The server kept these out of the list (over his plan's number of products: they wait in Deleted products): the undo of
    the change that put them in goes, with its "Saved" or "restored" (SaveNotice.tsx says what happened) */
export function changeHeld(scope: string, ids: number[]) {
  const gone = (e: Entry) => e.scope === scope && !e.undoing && !!e.adds?.some((id) => ids.includes(id));
  stack = stack.filter((e) => !gone(e));
  if (state.toast && gone(state.toast)) hideUndo();
}

/** Whether the toast of this offer still shows (its countdown not over, not closed, not undone or replaced) */
export const undoShowing = (id: number): boolean => state.toast?.id === id;

/** Undoes the newest change still kept (or the one with this id). */
export function runUndo(id?: number): Promise<boolean> {
  const same = id === undefined ? undefined : runs.get(id);
  if (same) return same;
  const list = fresh();
  const e = id === undefined ? list[list.length - 1] : list.find((x) => x.id === id);
  if (!e) {
    /* a button pressed for a change no longer kept: said, never ignored */
    if (id !== undefined) emit({ toast: state.toast?.id === id ? null : state.toast, note: { id: ++seq, kind: "changed" } });
    return Promise.resolve(false);
  }
  e.undoing = true;
  waiting.add(e);
  stack = stack.filter((x) => x.id !== e.id);
  const run = busy ? busy.then(() => undoOne(e)) : undoOne(e);
  busy = run;
  runs.set(e.id, run);
  void run.then((ok) => {
    if (busy === run) busy = null;
    if (!ok) runs.delete(e.id);
  });
  return run;
}

async function undoOne(e: Entry): Promise<boolean> {
  const mine = account;
  let out: Undone = false;
  try {
    /* its page closed while it waited its turn: only that page could put it back */
    if (!e.dropped) out = await e.undo();
  } catch {
    out = false;
  }
  e.undoing = false;
  waiting.delete(e);
  const why = out && typeof out === "object" ? out.why : undefined;
  const noAnswer = out === "offline" || out === "failed";
  const ok = out !== false && !noAnswer && out !== "refused" && !why;
  const shows = state.toast?.id === e.id;
  /* the server could not be reached, or had an error of its own: nothing changed, so it is said so and it can be tried again, from its toast (shown
     again unless a newer one took its place) or with Ctrl+Z. One that waits for its toast can only while that still
     shows: otherwise it is final. A change it could not undo for any other reason (it changed since) can't be undone
     later either. */
  const again = noAnswer && !e.dropped && (shows || !e.onSettle);
  if (again) {
    if (!e.onSettle) e.at = Date.now();
    stack = [...fresh(), e].sort((a, b) => a.id - b.id).slice(-UNDO_KEEP);
  } else if (ok) e.final = true;
  else settle(e);
  const toast = again && !state.toast && stack.includes(e) ? e : shows && !again ? null : state.toast;
  emit({ toast, ...(mine === account ? { note: { id: ++seq, kind: ok ? "undone" : typeof out === "string" ? out : "changed", ...(why ? { why } : {}) } } : {}) });
  return ok;
}

/** Waits for the undos running now (a log out waits for them, accounts.ts readyToLogOut) */
export async function undosDone(): Promise<void> {
  while (busy) await busy;
}

/** Hides the toast; the change can still be undone with Ctrl+Z for a while, unless it waited for its toast (onSettle). */
export function hideUndo(id?: number): void {
  if (!state.toast || (id !== undefined && state.toast.id !== id)) return;
  settle(state.toast);
  emit({ toast: null });
}

export function hideUndoNote(id: number): void {
  if (state.note?.id === id) emit({ note: null });
}

/** Whether Ctrl+Z has something to undo right now */
export const canUndo = () => fresh().length > 0;

/** A page that closes drops its undos (and its toast): only that page could put its list back. */
export function dropUndos(scope: string): void {
  waiting.forEach((e) => e.scope === scope && (e.dropped = true));
  stack = stack.filter((e) => e.scope !== scope);
  if (state.toast?.scope === scope) {
    settle(state.toast);
    emit({ toast: null });
  }
}

/** Every undo still kept goes (and its toast): his categories window renamed or deleted categories (categoryChanges.ts),
    which changed his products, discounts, store design and saved themes at once, so an undo made before it would put an
    old category name back (a product in a category of its own, a discount that matches nothing). */
export function dropAllUndos(): void {
  waiting.forEach((e) => (e.dropped = true));
  stack = [];
  if (state.toast) {
    settle(state.toast);
    emit({ toast: null });
  }
}

/* signed out, or into another account: what waited for its toast is final now (a proof is sent while the session still
   holds; one that can't be any more goes by itself, server/courierProof.ts releaseHeldProofs), and the next account finds
   nothing of his to undo */
onAccountChange(() => {
  account++;
  dropAllUndos();
  emit({ note: null });
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const empty: State = { toast: null, note: null };
export const useUndo = (): State => useSyncExternalStore(subscribe, () => state, () => empty);

/* ---------------- lists ---------------- */

/** A value written the same way whatever the order of its keys, to tell whether a saved item changed */
export const sameJson = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));

/** The undo of a change to a list kept by a page: every item the change added, removed or changed goes back to how it
    was in `before`, and every other item stays as it is now. It does nothing (and answers false) when one of those items
    changed since (`now()` no longer has it as `after` left it). `put` saves the list the way the page saves any change. */
export function listUndo<T, K extends string | number>(o: { before: T[]; after: T[]; key: (x: T) => K; now: () => T[]; put: (list: T[]) => void }): () => boolean {
  const { before, after, key } = o;
  const was = new Map(before.map((x) => [key(x), x] as const));
  const became = new Map(after.map((x) => [key(x), x] as const));
  const touched = [...new Set([...was.keys(), ...became.keys()])].filter((k) => {
    const a = was.get(k);
    const b = became.get(k);
    return !a || !b || sameJson(a) !== sameJson(b);
  });
  return () => {
    const cur = o.now();
    const curBy = new Map(cur.map((x) => [key(x), x] as const));
    for (const k of touched) {
      const c = curBy.get(k);
      const b = became.get(k);
      if (!c !== !b || (c && b && sameJson(c) !== sameJson(b))) return false;
    }
    const gone = new Set(touched.filter((k) => !was.has(k)));
    let next = cur.filter((x) => !gone.has(key(x))).map((x) => (touched.includes(key(x)) && was.has(key(x)) ? (was.get(key(x)) as T) : x));
    /* the ones the change took out come back where they were */
    before.forEach((x, i) => {
      const k = key(x);
      if (touched.includes(k) && !curBy.has(k)) next = [...next.slice(0, i), x, ...next.slice(i)];
    });
    o.put(next);
    return true;
  };
}

/** The undo of a saved value (a settings form, a switch): `put` saves `before` again the way the page saves it, unless
    the value changed since (`now()` is no longer `after`). Null when the save changed nothing (no undo is offered). */
export function valueUndo<T>(o: { before: T; after: T; now: () => T; put: (v: T) => void | boolean }): (() => boolean) | null {
  const after = sameJson(o.after);
  if (sameJson(o.before) === after) return null;
  return () => {
    if (sameJson(o.now()) !== after) return false;
    return o.put(o.before) !== false;
  };
}

/** What this browser's storage holds under each key (null: nothing), for storageUndo */
export function snapshot(keys: string[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const k of keys) {
    try {
      out[k] = localStorage.getItem(k);
    } catch {
      out[k] = null;
    }
  }
  return out;
}

/** The undo of a change a page saved straight into this browser's storage (several keys at once, as My themes does): every
    key goes back to what it held `before`, unless one of them changed since the change (`after`). `then` lets the page
    show it again. Null when the change wrote nothing. */
export function storageUndo(before: Record<string, string | null>, after: Record<string, string | null>, then?: () => void): (() => boolean) | null {
  const keys = Object.keys(before);
  if (keys.every((k) => before[k] === after[k])) return null;
  return () => {
    const now = snapshot(keys);
    if (keys.some((k) => now[k] !== after[k])) return false;
    try {
      for (const k of keys) {
        if (before[k] === after[k]) continue;
        const v = before[k];
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      }
    } catch {
      return false;
    }
    then?.();
    return true;
  };
}

/* ---------------- words ---------------- */

/* the counted nouns live in arCount.ts, which the server can read too */
export { arCount, arManyAt } from "./arCount";
