import { useEffect, useSyncExternalStore } from "react";
import { onAccountChange, onTourWritten } from "../accountChange";
import type { Lang } from "../content";
import { onServer } from "../merchantApi";
import { onHereChange } from "../pageStorage";
import { leaveUnasked, maySend, stopped, tellNote } from "../session";
import { changed, withFields } from "./apply";
import { backend, unsure, type Done, type Outcome, type Read, type Said } from "./backend";
import { same } from "./item";
import { EVERY_KIND, isKind, isList, KIND_NAMES, KINDS, LISTS, ONE, type ItemSet, type Kind, type Kinds, type ListKind, type ListRule, type Lists, type One, type OneKind } from "./kinds";
import { clearSlots, kindNow, putSlot, slot, START, type Slot } from "./now";
import { itemDiff, opRule, withItems, type Op } from "./ops";

/* THE STORE'S VALUES AS THE PAGES HAVE THEM: what the server last said, in this page's memory only (now.ts). Nothing here
   is kept in the browser, and nothing is ever sent later by itself: a change is sent when he makes it, and its answer
   says what became of it.

     const goal = useKind("goal");                       // goal.state, goal.value; goal.going: a change on its way
     const r = await change("goal", goal.value, { amount: 2500 });
     const list = useKind("reminders");                  // list.value: the items; list.shown: with what shows at once
     const r = await setItem("reminders", saw, { ...saw, active: false });

   A page draws its placeholder until `state` is "ready"; "failed" has reload(), and is asked again by itself. */

export { kindNow, type Outcome, type Slot };

/* the number of the last change each value is from: an answer that took longer never puts an older one back */
let revs: Partial<Record<Kind, number>> = {};
/* and each item of a list, as the pages have it: the number of the change it was read at (seenAt) */
const readFrom = new WeakMap<object, number>();
const numbered = (items: readonly (object | null)[], rev: number) => items.forEach((x) => x && !readFrom.has(x) && readFrom.set(x, rev));
/* goes up when the account changes: an answer asked for before belongs to the other one */
let turn = 0;
/* what this page asked for: read again when something may have changed */
const asked = new Set<Kind>();
const readAt = new Map<Kind, number>();
/* the last change of each kind still on its way */
const queue = new Map<Kind, Promise<Outcome>>();
/* what the changes on their way show at once, in their order. `set`: the fields they set, for a value there is one of. */
type Shown = { kind: Kind; show: (now: never) => unknown; set?: object };
const showing = new Map<Kind, Shown[]>();

const listeners = new Map<Kind, Set<() => void>>();
const open = (k: Kind) => !!listeners.get(k)?.size;
const anyOpen = () => EVERY_KIND.some(open);
const drawn = new Set<Kind>();
/* the pages of what changed since the last time draw it again */
function tell() {
  const kinds = [...drawn];
  drawn.clear();
  new Set(kinds.flatMap((k) => [...(listeners.get(k) ?? [])])).forEach((l) => l());
}
function set<K extends Kind>(k: K, part: Partial<Slot<K>> = {}) {
  const on = showing.get(k) ?? [];
  const value = (part.value ?? slot(k).value) as Kinds[K];
  const sets = on.flatMap((x) => x.set ?? []);
  const shown = on.reduce<unknown>((v, x) => x.show(v as never), value) as Kinds[K];
  putSlot<Kind>(k, { ...part, shown, going: (sets.length ? Object.assign({}, ...sets) : null) } as Partial<Slot>);
  drawn.add(k);
}

/* Everything here goes, as in a page just opened: another account, or the tour written again */
function forget() {
  turn++;
  revs = {};
  for (const m of [readAt, queue, showing, onWay, rereading, forms, unheard]) m.clear();
  together = null;
  clearSlots();
  EVERY_KIND.forEach((k) => drawn.add(k));
}

/* an answer of this number says something of the kind that this page did not know already */
const newer = (k: Kind, rev: number) => rev >= (revs[k] ?? 0);

/* ---------------- reading ---------------- */

/* Gives the kinds to ask for again: the page has another value by now than the one the server found the same */
function take(read: Read): Kind[] {
  for (const k of EVERY_KIND) {
    const value = read.values[k];
    if (!value || !newer(k, read.rev)) continue;
    revs[k] = read.rev;
    if (isList(k)) numbered(value as Item[], read.rev);
    set(k, { state: "ready", value, v: read.versions[k] ?? null });
  }
  const same = read.same.filter((k) => newer(k, read.rev));
  const other = same.filter((k) => slot(k).v !== read.versions[k]);
  for (const k of same) {
    if (other.includes(k)) continue;
    revs[k] = read.rev;
    if (!isList(k)) continue;
    /* an item whose Save had no answer reads the same: it may be so once more (5 came in, 5 sold). A form opened on it from
       now on saw that, one that is open did not (seenAt) */
    const his = (x: Item) => forms.has(keyOfItem(k, x.id));
    const items = slot(k).value as Item[];
    if (!items.some(his)) continue;
    const value = items.map((x) => (his(x) ? { ...x } : x));
    numbered(value, read.rev);
    set(k, { value } as Partial<Slot>);
  }
  return other;
}

/* what could not be read the first time is asked again by itself while a page waits for it, less and less often */
const RETRY_MS = 5_000;
const RETRY_MOST_MS = 60_000;
let retry: ReturnType<typeof setTimeout> | null = null;
let tries = 0;
const failed = () => EVERY_KIND.filter((k) => slot(k).state === "failed");
function retryLater() {
  if (retry) clearTimeout(retry);
  retry = null;
  if (!failed().length) return void (tries = 0);
  retry = setTimeout(() => anyOpen() && void ask(failed()), Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** tries++));
}

/* the small ones go together: one asked for brings the others */
const SMALL: readonly Kind[] = KIND_NAMES.filter((k) => !KINDS[k].asked);
const onWay = new Map<Kind, Promise<boolean>>();
/* those asked for in this moment, before their one request goes */
let together: { kinds: Set<Kind>; job: Promise<boolean> } | null = null;

/* Gives whether they could be read */
async function readThese(kinds: Set<Kind>): Promise<boolean> {
  const mine = turn;
  await null;
  if (mine !== turn) return false;
  together = null;
  const have = Object.fromEntries([...kinds].flatMap((k) => (slot(k).state === "ready" && slot(k).v !== null ? [[k, slot(k).v]] : []))) as Partial<Record<Kind, string>>;
  const read = await backend().read([...kinds], have);
  if (mine !== turn) return false;
  for (const k of kinds) {
    onWay.delete(k);
    readAt.set(k, Date.now());
  }
  const other = read ? take(read) : [];
  if (other.length) void ask(other);
  for (const k of kinds) if (slot(k).state === "loading") set(k, { state: "failed" });
  retryLater();
  tell();
  return !!read;
}
/** Asks for these; one already on its way is waited for. Nothing is asked in a tab whose session is gone: its pages keep
    what they show until it has left, and never show this browser's own store (a guest's) once he is signed out. Gives
    whether they could be read. */
async function ask(kinds: readonly Kind[]): Promise<boolean> {
  if (stopped()) return false;
  const jobs = new Set<Promise<boolean>>();
  for (const k of new Set(kinds.flatMap((k) => (SMALL.includes(k) ? [...SMALL] : [k])))) {
    let job = onWay.get(k);
    if (!job) {
      if (!together) {
        const next = new Set<Kind>();
        together = { kinds: next, job: readThese(next) };
      }
      together.kinds.add(k);
      onWay.set(k, (job = together.job));
    }
    jobs.add(job);
  }
  return (await Promise.all(jobs)).every(Boolean);
}
/** Asks for the store's values again: these, or those this page has asked for. The ones shown stay while it asks, and when
    it can't be reached. */
export async function reload(kinds: readonly Kind[] = [...asked]): Promise<void> {
  kinds.forEach((k) => asked.add(k));
  await ask(kinds);
}
/** Asks for what a page that is about to run needs (opening.ts), in one request */
export function readFirst(kinds: readonly Kind[]): void {
  watch();
  kinds.forEach((k) => asked.add(k));
  void ask(kinds.filter((k) => slot(k).state !== "ready"));
}
/* after a change made elsewhere: an ask already on its way may have been answered before it */
async function again(kinds: readonly Kind[] = [...asked]): Promise<boolean> {
  const mine = turn;
  await Promise.all(kinds.map((k) => onWay.get(k)));
  return mine === turn && ask(kinds);
}

/** Something of a store that is not saved by these ways changed these kinds on the server: read again here when a page has
    asked for them, and in the other tabs */
export function changedOutside(kinds: readonly Kind[]): void {
  watch();
  if (!onServer()) return;
  others?.postMessage([...kinds]);
  void again(kinds.filter((k) => asked.has(k)));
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
    asked.clear();
    tell();
    const now = EVERY_KIND.filter(open);
    if (now.length) void reload(now);
  });
  onTourWritten(() => {
    forget();
    drawn.clear();
  });
  if (typeof BroadcastChannel !== "undefined") {
    others = new BroadcastChannel("bastah-store");
    others.onmessage = (e: MessageEvent<unknown>) => void (onServer() && Array.isArray(e.data) && again(e.data.filter((k): k is Kind => isKind(k) && asked.has(k))));
  }
  window.addEventListener("online", () => anyOpen() && void reload());
  /* a change still on its way may not be kept if the page goes now: the browser asks first ("leave site?") */
  window.addEventListener("beforeunload", (e) => {
    if (!changing() || leaveUnasked()) return;
    e.preventDefault();
    e.returnValue = "";
  });
  onHereChange(() => !onServer() && void again());
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && anyOpen() && void ask([...asked].filter((k) => Date.now() - (readAt.get(k) ?? 0) > FRESH_MS)));
}

/* one for each kind, always the same: a page drawn again goes on listening */
const subscribers = new Map(
  EVERY_KIND.map((k) => [
    k,
    (l: () => void) => {
      watch();
      asked.add(k);
      if (!listeners.has(k)) listeners.set(k, new Set());
      listeners.get(k)?.add(l);
      return () => void listeners.get(k)?.delete(l);
    },
  ]),
);
const nobody = () => () => {};

/** One of the store's values, asked for when the first page needs it. `on` false: never asked for nor heard of (a visitor's
    page, the staff's). */
export function useKind<K extends Kind>(kind: K, on = true): Slot<K> {
  const start = START[kind] as Slot<K>;
  const now = useSyncExternalStore(on ? subscribers.get(kind) ?? nobody : nobody, () => (on ? slot(kind) : start), () => start);
  useEffect(() => {
    if (on && slot(kind).state !== "ready") void ask([kind]);
  }, [kind, on]);
  return now;
}
/** Calls `f` when the value changes, and asks for it as useKind does. Gives the function that stops it. */
export function listen(kind: Kind, f: () => void): () => void {
  const stop = (subscribers.get(kind) ?? nobody)(f);
  if (slot(kind).state !== "ready") void ask([kind]);
  return stop;
}
/** Waits until these are known (kindNow), asked for if they were not. False: they could not be read, or the account
    changed meanwhile. */
export async function ready(...kinds: Kind[]): Promise<boolean> {
  watch();
  const mine = turn;
  kinds.forEach((k) => asked.add(k));
  const missing = kinds.filter((k) => slot(k).state !== "ready");
  if (missing.length) await ask(missing);
  return mine === turn && kinds.every((k) => slot(k).state === "ready");
}

/* ---------------- changing ---------------- */

export type SendOptions<K extends Kind = Kind> = {
  /** in the same request, after it: all of it is done or none */
  also?: readonly Op[];
  /** what shows at once (Slot.shown), taken off when it is not kept */
  show?: (now: Kinds[K]) => Kinds[K];
  /** what this change makes of the values the page has, when its answer does not carry them. One that can't say is answered
      once they are read again: his next change goes by them and names their versions. */
  mine?: (had: Partial<Kinds>, r: { now: number; data: Record<string, unknown> }) => Partial<Kinds>;
  /** how long an answer may take: 15 s, a list's 90 s */
  wait?: number;
  /** the page closes: sent once */
  leaving?: boolean;
};
const NOTHING: Outcome = { result: "ok", data: {} };
const NOT_HIS: Outcome = { result: "refused" };

const rereading = new Map<Kind, Promise<void>>();
/* What a change's answer makes of the values here. One it can't bring up to date is read again. */
function apply(said: Said, data: Record<string, unknown>, mine: SendOptions["mine"]) {
  const kinds = EVERY_KIND.filter((k) => said.versions[k] && newer(k, said.rev));
  const fits = kinds.filter((k) => slot(k).state === "ready" && slot(k).v === said.versions[k]?.from);
  /* what it goes by too: the values here the answer does not name are as he sent it from */
  const had = EVERY_KIND.filter((k) => fits.includes(k) || (slot(k).state === "ready" && !said.versions[k]));
  const his = mine?.(Object.fromEntries(had.map((k) => [k, slot(k).value])), { now: said.now, data }) ?? {};
  const old: Kind[] = [];
  for (const k of kinds) {
    const to = said.versions[k]?.to ?? null;
    let value = said.values[k];
    /* (or the page has what it left already: its items are from this change now, seenAt) */
    if (!value && (fits.includes(k) || (slot(k).state === "ready" && slot(k).v === to))) value = ((fits.includes(k) ? his[k] : undefined) ?? (isList(k) && said.items[k] ? withItems(k, slot(k).value as never, said.items[k] as never) : undefined)) as typeof value;
    if (!value && slot(k).state !== "ready") continue;
    if (value) {
      revs[k] = said.rev;
      if (isList(k)) numbered(value as Item[], said.rev);
      set(k, { state: "ready", value, v: to });
    } else if (slot(k).v !== to) old.push(k);
  }
  if (!old.length) return;
  const job = again(old).then(() => old.forEach((k) => rereading.get(k) === job && rereading.delete(k)));
  old.forEach((k) => rereading.set(k, job));
}

type Sending = Pick<SendOptions, "also" | "mine" | "wait" | "leaving">;
const rulesOf = (ops: readonly Op[]) => ops.map((op) => ({ op, rule: opRule(op.kind, op.op) }));
/* they say by how much, not how many */
const counting = (ops: readonly Op[]) => rulesOf(ops).some(({ op, rule }) => rule?.counts?.(op));
const once = (ops: readonly Op[]) => rulesOf(ops).some(({ rule }) => rule?.once);
/* An "ok" kept from an earlier press, and what it did is not what is there now: these words are a new change. Not for an op
   that would then be another one, and one that `counts` only when he saw what it did (`seen`: the number of what he saw). */
function stale(ops: readonly Op[], { rev, versions }: Said, seen: number): boolean {
  if (once(ops)) return false;
  if (counting(ops)) return seen >= rev;
  return kindsOf(ops).some((k) => slot(k).state === "ready" && (revs[k] ?? 0) > rev && slot(k).v !== versions[k]?.to);
}
/* Sends it now, for the account of `mine`: its place in the line is `inLine`'s. */
async function post(mine: number, ops: readonly Op[], o: Sending, seen = 0, anew = false): Promise<Done> {
  if (mine !== turn || stopped()) return { outcome: NOT_HIS };
  const { outcome, said, before } = await backend().send(ops, { wait: o.wait, leaving: o.leaving, anew });
  /* signed out, or another account, meanwhile */
  if (mine !== turn) return { outcome: NOT_HIS };
  if (before && said && outcome.result === "ok") {
    /* what it did is not new: all it changed is read as it is now, before his page goes on from it */
    const read = await again(EVERY_KIND.filter((k) => slot(k).state === "ready" && (said.versions[k] || ops.some((x) => x.kind === k))));
    if (mine !== turn) return { outcome: NOT_HIS };
    /* it was done, but whether it still is can't be told. (One that is told by itself is, whatever is there now: stale.) */
    if (!read && !once(ops) && !counting(ops)) return { outcome: { result: "offline" } };
    if (stale(ops, said, seen)) return post(mine, ops, o, seen, true);
  }
  if (said) {
    for (const k of EVERY_KIND) if (isList(k)) numbered((said.items[k] ?? []).map((x) => x.value), said.rev);
    if (outcome.result === "ok") apply(said, outcome.data, o.mine);
    else apply(said, {}, undefined);
    const wrote = EVERY_KIND.filter((k) => said.versions[k] && said.versions[k]?.from !== said.versions[k]?.to);
    if (outcome.result === "ok" && wrote.length) others?.postMessage(wrote);
  }
  /* kept, but a picture it names is gone from the server: said (SaveNotice.tsx), and the same file chosen again is sent */
  if (outcome.result === "ok" && outcome.gone?.length) {
    const { gone } = outcome;
    tellNote("picture-gone");
    void import("../media").then((m) => m.forgetSent(gone));
  }
  if (said && outcome.result === "ok" && o.mine) await Promise.all(EVERY_KIND.map((k) => said.versions[k] && rereading.get(k)));
  return { outcome, said };
}
/* A change waits for those of its kinds still on their way. It never throws. Whether this tab may send is asked as he
   presses, not when its turn comes: a tab that hands over (oneTab.ts) may send no more at once, and what was pressed before
   still goes. */
function inLine(kinds: readonly Kind[], show: Shown | null, run: (mine: number) => Promise<Outcome>): Promise<Outcome> {
  if (!maySend()) return Promise.resolve(NOT_HIS);
  watch();
  const mine = turn;
  const before = kinds.map((k) => queue.get(k));
  const hide = () => {
    if (mine !== turn || !show) return;
    showing.set(show.kind, (showing.get(show.kind) ?? []).filter((x) => x !== show));
    set(show.kind);
    tell();
  };
  const sent = async (): Promise<Outcome> => {
    await Promise.all(before);
    if (mine !== turn) return NOT_HIS;
    return run(mine).catch((e) => {
      console.error("[store] a change", e);
      return { result: "offline" };
    });
  };
  const job: Promise<Outcome> = sent().then((outcome) => {
    if (mine !== turn) return NOT_HIS;
    for (const k of kinds) if (queue.get(k) === job) queue.delete(k);
    /* what it shows stays until its list is read again, when its answer could not bring it up to date */
    const reading = show && rereading.get(show.kind);
    if (reading) void reading.then(hide);
    else hide();
    tell();
    return outcome;
  });
  kinds.forEach((k) => queue.set(k, job));
  if (show) {
    showing.set(show.kind, [...(showing.get(show.kind) ?? []), show]);
    set(show.kind);
    tell();
  }
  return job;
}
const sendNow = async (mine: number, ops: readonly Op[], o: Sending) => (await post(mine, ops, o)).outcome;
const kindsOf = (ops: readonly Op[]) => [...new Set(ops.map((o) => o.kind))];
const shown = <K extends Kind>(kind: K, show: SendOptions<K>["show"]): Shown | null => (show ? { kind, show } : null);

/* A change of what there is one of that had no answer, twice: it may be done, though he was told nothing was kept. Its same
   words again are the same request. Other words for the same thing go after it: it is sent first, as it was, and they are
   made on what it left. Known in this page's memory only, until it is answered. (Of a list's items: `forms`, below.) */
const unheard = new Map<string, { ops: readonly Op[]; o: Sending }[]>();
const NONE: readonly Op[] = [];
type After = { done: readonly Op[]; there: (kind: Kind) => object };
const fieldsOf = (kind: Kind, ops: readonly Op[]) => ops.flatMap((x) => (x.kind === kind && x.op === "set" ? Object.keys(x.set as object) : []));
/* they set the same field */
const meet = (a: readonly Op[], b: readonly Op[]) => kindsOf(a).some((k) => fieldsOf(k, a).some((f) => fieldsOf(k, b).includes(f)));
/* What goes with his words, once the lost ones are done: not again what those did, and a field they set is as they left it */
function restOf(also: readonly Op[], { done, there }: After): Op[] {
  return also.filter((x) => !done.some((y) => same(x, y))).map((x) => {
    const did = isList(x.kind) || x.op !== "set" ? [] : done.filter((y) => y.kind === x.kind && y.op === "set");
    const was = x.was as Record<string, unknown>;
    const left = Object.keys(did.length ? was : {}).filter((f) => did.some((y) => Object.hasOwn(y.set as object, f) && same((y.was as typeof was)[f], was[f])));
    const now = there(x.kind) as typeof was;
    return left.length ? { ...x, was: { ...was, ...Object.fromEntries(left.map((f) => [f, now[f] ?? null])) } } : x;
  });
}
/* Sends what `make` gives, after the lost ones of `key` it `goesOn` from */
async function sendAfter(mine: number, key: string, make: (after: After) => { ops: readonly Op[]; o: Sending }, goesOn: (lost: readonly Op[], ops: readonly Op[]) => boolean): Promise<Outcome> {
  const heard = (ops: readonly Op[], lost?: { ops: readonly Op[]; o: Sending }) => unheard.set(key, [...(unheard.get(key) ?? []).filter((x) => !same(x.ops, ops)), ...(lost ? [lost] : [])]);
  let after: After = { done: NONE, there: (k) => slot(k).value };
  let now = make(after);
  let told = NOTHING;
  for (const lost of unheard.get(key) ?? []) {
    if (same(lost.ops, now.ops) || !goesOn(lost.ops, now.ops)) continue;
    const { outcome, said } = await post(mine, lost.ops, { ...lost.o, leaving: now.o.leaving });
    if (unsure(outcome) || mine !== turn) return outcome;
    heard(lost.ops);
    /* refused: his words go as he typed them */
    if (outcome.result !== "ok") continue;
    /* (an answer that had no room for the values: as they are read again) */
    await Promise.all(kindsOf(lost.ops).map((k) => rereading.get(k)));
    after = { done: [...after.done, ...lost.ops], there: (k) => said?.values[k] ?? slot(k).value };
    now = make(after);
    told = outcome;
  }
  if (!now.ops.length) return told;
  const { outcome } = await post(mine, now.ops, now.o);
  if (mine !== turn) return NOT_HIS;
  heard(now.ops, unsure(outcome) ? now : undefined);
  return outcome;
}

/** Sends what he changed between `saw` and `now` (the fields that differ, nothing else), after a change of the same kind
    still on its way */
export function change<K extends OneKind>(kind: K, saw: One[K], now: One[K], o: SendOptions<K> = {}): Promise<Outcome> {
  const diff = changed(kind, saw, now);
  const { also = NONE } = o;
  const key = keyOfItem(kind, ONE);
  if (!diff && !also.length && !unheard.get(key)?.length) return Promise.resolve(NOTHING);
  const make = (after: After) => {
    const had = after.there(kind) as One[K];
    const mine = after.done.length ? changed(kind, had, { ...had, ...pick(now, [...fieldsOf(kind, after.done), ...Object.keys(diff?.set ?? {})]) }) : diff;
    return { ops: [...(mine ? [{ op: "set", kind, id: ONE, ...mine }] : []), ...restOf(also, after)], o };
  };
  const show = o.show ?? (diff ? (v: Kinds[K]) => withFields(kind, v as One[K], diff.set) as Kinds[K] : undefined);
  return inLine(kindsOf([{ kind } as Op, ...also]), show ? { kind, show, set: diff?.set } : null, (mine) => sendAfter(mine, key, make, (lost, ops) => !diff || meet(lost, ops)));
}

/** Sends these ops in one request: all of them are done or none. `show` is of the first one's kind. */
export function send(ops: readonly [Op, ...Op[]], o: SendOptions = {}): Promise<Outcome> {
  const all = [...ops, ...(o.also ?? [])];
  const [op] = all;
  const show = shown(ops[0].kind, o.show);
  if (all.length === 1 && op.op === "set" && isList(op.kind) && !op.ids) return inLine([op.kind], show, (mine) => sendSet(mine, op, o));
  for (const x of all) for (const m of [forms, unheard]) m.delete(keyOfItem(x.kind, x.id));
  return inLine(kindsOf(all), show, (mine) => sendNow(mine, all, o));
}
/** Sends one op that says itself what he saw (his link, a page). `make`: the op, null when nothing is left to send; `did`,
    what turned out to be done since of what he sent before with no answer: he goes on from that. */
export function sendOnLast<O extends Op>(kind: Kind, id: string, make: (did: readonly O[]) => O | null, mine?: (op: O) => SendOptions["mine"]): Promise<Outcome> {
  const ops = ({ done }: After) => {
    const op = make(done as readonly O[]);
    return { ops: op ? [op] : NONE, o: { mine: op ? mine?.(op) : undefined } };
  };
  return inLine([kind], null, (turn) => sendAfter(turn, keyOfItem(kind, id), ops, () => true));
}

/* A Save of an item that had no answer, twice: it may be done, though he was told nothing was kept. Its same words again
   are the same request. Other words go after it: it is sent first, as it was, and they are built on what it made of the
   item. What is known of the forms where that happened, in this page's memory only, until a Save of the form is kept or the
   item is deleted or brought back. */
type Item = { id: string | number };
type Kept = { op: Op; data: Record<string, unknown>; before?: Kept };
type Lost = { ops: readonly Op[]; seen: number };
type Form = {
  /** the ones with no answer, in their order, each with the number of what he saw when he made it (seenAt): his last Save,
      and an Undo or another change of the item's fields (sendSet) */
  lost?: readonly Lost[];
  /** the ones that turned out to be done since what he saw, the last first; the item as that one gave it, and its number */
  kept?: { last: Kept; had: Item; rev: number };
  /** a new item that is made: from then on its form is one of an item that is there */
  made?: Item;
  /** all that is done of what he sent, how it left the values there is one of, and what the last answer said */
  done: readonly Op[];
  left?: Said["values"];
  said: Outcome;
};
const forms = new Map<string, Form>();
/* The changes of sendSet found done as they were sent again before a Save: pressed again they are not done twice. Until a
   Save built on them is kept, which put back what he saw (its own Undo takes them back too). */
const doneBefore = new WeakMap<Op, Outcome>();
const keyOfItem = (kind: Kind, id: string | number) => `${kind}/${id}`;
/* The number of the change that what he saw of an item is from: of the object the list gave him, or of the one there now when
   it says the same. Not known: older than any. */
function seenAt(kind: ListKind, saw: Item): number {
  const now = readFrom.has(saw) ? saw : (slot(kind).value as Item[]).find((x) => x.id === saw.id && same(x, saw));
  return (now && readFrom.get(now)) ?? 0;
}
const pick = (v: object, fields: readonly string[]) => Object.fromEntries(fields.map((f) => [f, (v as Record<string, unknown>)[f] ?? undefined]));
/* the parts of an op, with what its answer said and the ones before it */
const partsOf = ({ op: { op: _o, kind: _k, id: _i, ...parts }, data, before }: Kept): ItemSet => ({ ...parts, ...data, ...(before ? { before: partsOf(before) } : {}) }) as ItemSet;

/* What his Save sends: `now`, on what he `saw`, after what turned out to be done since */
function setOf<K extends ListKind>(kind: K, saw: Lists[K], now: Lists[K], more: unknown, kept: Form["kept"]): Op | null {
  const rule: ListRule<Lists[K]> = LISTS[kind];
  let set = itemDiff(kind, saw, now, more);
  if (kept && rule.onTop) set = rule.onTop(partsOf(kept.last), kept.had as Lists[K], saw, now, more);
  else if (kept) {
    const fields = Object.keys(set?.set ?? {});
    for (let k: Kept | undefined = kept.last; k; k = k.before) fields.push(...Object.keys(k.op.set as object));
    set = itemDiff(kind, kept.had as Lists[K], { ...kept.had, ...pick(now, fields) } as Lists[K], more);
  }
  return set && { op: "set", kind, id: String(saw.id), ...set };
}

/* A Save of a form. `add`: a new item's own op. `saw`: an item that is there. `nowOn`: how he wants it, on the item it is. */
type Typed<K extends ListKind> = { key: string; kind: K; add?: Op; saw?: Lists[K]; nowOn: (item: Lists[K], done: readonly Op[]) => Lists[K]; more?: unknown };
async function save<K extends ListKind>(mine: number, { key, kind, add, saw: opened, nowOn, more }: Typed<K>, o: Sending): Promise<Outcome> {
  const form: Form = { done: [], said: NOTHING, ...forms.get(key) };
  const saw = () => (form.made ?? opened) as Lists[K] | undefined;
  const seen = () => {
    const item = saw();
    return item ? seenAt(kind, item) : 0;
  };
  const words = (): Op[] => {
    const item = saw();
    const op = item ? setOf(kind, item, nowOn(item, form.done), more, form.kept) : add;
    return [...(op ? [op] : []), ...restOf(o.also ?? [], { done: form.done, there: (k) => form.left?.[k] ?? slot(k).value })];
  };
  /* the form was opened again since: he saw what they did */
  if (form.kept && seen() >= form.kept.rev) form.kept = undefined;

  let ops = words();
  const before = form.lost ?? [];
  for (const x of before.length === 1 && same(before[0].ops, ops) ? [] : before) {
    const { ops: lost, seen: then } = x;
    const { outcome, said } = await post(mine, lost, o, then);
    if (unsure(outcome) || mine !== turn || stopped()) return outcome;
    form.lost = form.lost?.filter((y) => y !== x);
    /* refused: his words go as he typed them */
    if (outcome.result === "ok" && said) {
      lost.forEach((y) => doneBefore.set(y, outcome));
      form.done = [...form.done, ...lost];
      form.left = { ...form.left, ...said.values };
      form.said = outcome;
      const [op] = lost;
      const named = outcome.items?.[kind];
      /* (an answer that had no room for the items: as they are read again) */
      if (!named) await (rereading.get(kind) ?? ask([kind]));
      const had = named ? named.find((x) => x.id === op.id || op.op === "add")?.value : (slot(kind).value as Lists[K][]).find((x) => String(x.id) === op.id);
      if (op.kind === kind && had && op.op === "add") form.made = had;
      else if (op.kind === kind && had && op.op === "set" && seen() < said.rev) {
        /* (the answer of one done before the last one is the older item) */
        const newest = form.kept && form.kept.rev > said.rev ? form.kept : { had, rev: said.rev };
        form.kept = { ...newest, last: { op, data: outcome.data, before: form.kept?.last } };
      }
    }
    forms.set(key, form);
    ops = words();
  }
  /* "ok" says all that this Save did since what he saw, also what those before it did: his Undo takes all of it back */
  const whole = (o: Outcome, last?: Op): Outcome => (o.result === "ok" && form.kept ? { ...o, data: { ...partsOf(last ? { op: last, data: o.data, before: form.kept.last } : form.kept.last) } } : o);
  const builtOn = () => {
    for (let k = form.kept?.last; k; k = k.before) doneBefore.delete(k.op);
  };
  if (!ops.length) {
    forms.delete(key);
    builtOn();
    return whole(form.said);
  }
  const at = seen();
  const { outcome } = await post(mine, ops, o, at);
  if (mine !== turn) return NOT_HIS;
  /* the session is gone: what is known of the form is still so */
  if (stopped()) return outcome;
  if (unsure(outcome)) forms.set(key, { ...form, lost: [{ ops, seen: at }] });
  else {
    const there = outcome.result === "changed" ? outcome.items?.[kind] : undefined;
    const made = add && there?.[0]?.value;
    /* a new one that is made stays known until its form is done: added again it would be two */
    if (made) forms.set(key, { made, done: form.done, left: form.left, said: form.said });
    /* refused, or what went with it was changed elsewhere: what is known of the item is still so */
    else if (outcome.result !== "ok" && !there && (form.made || form.kept)) forms.set(key, { ...form, lost: undefined });
    else forms.delete(key);
  }
  if (outcome.result === "ok") builtOn();
  return whole(outcome, ops.find((x) => x.kind === kind && x.op === "set"));
}

/* An item's fields as an op says them itself (the Undo of a Save). With no answer it may be done: it is known with the
   item's form, so the next Save goes after it. */
async function sendSet(mine: number, op: Op, o: Sending): Promise<Outcome> {
  const key = keyOfItem(op.kind, op.id);
  const lost = () => forms.get(key)?.lost ?? [];
  const done = doneBefore.get(op);
  /* a Save after it that had no answer may have put back what he saw: known once that one is sent again */
  if (done) return lost().length ? { result: "offline" } : done;
  const ops = [op];
  const had = lost().find((x) => same(x.ops, ops));
  const item = (slot(op.kind).value as Item[]).find((x) => String(x.id) === op.id);
  const it = had ?? { ops, seen: (item && readFrom.get(item)) ?? 0 };
  const { outcome } = await post(mine, ops, o, it.seen);
  if (mine !== turn) return NOT_HIS;
  if (stopped()) return outcome;
  const form = forms.get(key) ?? { done: NONE, said: NOTHING };
  const left = unsure(outcome) ? (had ? lost() : [...lost(), it]) : lost().filter((x) => x !== had);
  if (left.length || form.kept || form.made) forms.set(key, { ...form, lost: left });
  else forms.delete(key);
  return outcome;
}
/** The Undo of a Save of an item: `back` takes it back (products.ts undoOf). One op however often it is pressed, so one
    that turned out to be done is not done again. */
export function undoItem(kind: ListKind, id: string | number, back: ItemSet): () => Promise<Outcome> {
  const op: Op = { op: "set", kind, id: String(id), ...back };
  return () => send([op]);
}

/** Adds an item, in front or as the `last`. `id`: its form's tempId(), the same for each Save of that form. */
export function addItem<K extends ListKind>(kind: K, id: string, value: Partial<Lists[K]>, { last, ...o }: SendOptions<K> & { last?: true } = {}): Promise<Outcome> {
  const add: Op = { op: "add", kind, id, ...(LISTS[kind].added?.(value) ?? { value }), ...(last ? { last } : {}) };
  const nowOn = (item: Lists[K], done: readonly Op[]) => {
    const fields = [...done, add].flatMap((x) => (x.kind === kind ? Object.keys((x.value ?? x.set ?? {}) as object) : []));
    return { ...item, ...pick(value, fields), ...value, id: item.id };
  };
  return inLine(kindsOf([add, ...(o.also ?? [])]), shown(kind, o.show), (mine) => save(mine, { key: keyOfItem(kind, id), kind, add, nowOn }, o));
}

/** Sends what he changed of an item between `saw` (as the list, or an answer, gave it) and `now`. `more`: what his Save says
    beside the fields (the list's own `diff`). */
export function setItem<K extends ListKind>(kind: K, saw: Lists[K], now: Lists[K], { more, ...o }: SendOptions<K> & { more?: unknown } = {}): Promise<Outcome> {
  const key = keyOfItem(kind, now.id);
  if (!itemDiff(kind, saw, now, more) && !o.also?.length && !forms.has(key)) return Promise.resolve(NOTHING);
  return inLine(kindsOf([{ kind } as Op, ...(o.also ?? [])]), shown(kind, o.show), (mine) => save(mine, { key, kind, saw, nowOn: () => now, more }, o));
}

/** Deletes an item, shown so at once; restoreItem brings it back to its place for a day. `was` (the Undo of an add): only
    while it is still as he left it. */
export function removeItem(kind: ListKind, id: string | number, was?: object): Promise<Outcome> {
  const show = (list: Kinds[Kind]) => (list as Item[]).filter((x) => x.id !== id) as Kinds[Kind];
  return send([{ op: "remove", kind, id: String(id), ...(was ? { was } : {}) }], { show });
}
export const restoreItem = (kind: ListKind, id: string | number): Promise<Outcome> => send([{ op: "restore", kind, id: String(id) }]);

/** The version of what the page has of this kind, for an op that names the one he saw ("": nothing is saved) */
export const versionNow = (kind: Kind): string => slot(kind).v ?? "";
/** The change of this kind still on its way, for a page opened again meanwhile that shows what became of it */
export const onItsWay = (kind: Kind): Promise<Outcome> | null => queue.get(kind) ?? null;
/** A change is on its way */
export const changing = (): boolean => queue.size > 0;
/** Waits for all of them, also those made meanwhile. False: one of them had no answer, so it may not be kept. */
export async function changesDone(): Promise<boolean> {
  let answered = true;
  while (changing()) if ((await Promise.all(queue.values())).some(unsure)) answered = false;
  return answered;
}

/** What an Undo made of a change says (undo.ts). `said`: a kind's own words for a refusal, by its code. */
export const undone = (o: Outcome, said?: Record<string, (l: Lang) => string>): boolean | "offline" | "failed" | "refused" | { why: (l: Lang) => string } =>
  o.result === "ok" ? true : o.result === "changed" ? false : o.result === "refused" && o.code && said && Object.hasOwn(said, o.code) ? { why: said[o.code] } : o.result;
