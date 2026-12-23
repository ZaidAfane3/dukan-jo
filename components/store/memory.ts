import { useEffect, useSyncExternalStore } from "react";
import { onAccountChange, onTourWritten } from "../accountChange";
import type { Lang } from "../content";
import { storageEventIs } from "../demoSandbox";
import { onServer } from "../merchantApi";
import { DESIGN_KEPT, SAVE_REFUSED, waitingKeys } from "../serverSync";
import { changed, withFields } from "./apply";
import { backend, closeHere, type Outcome, type Read, type Said } from "./backend";
import { same } from "./item";
import { EVERY_KIND, isKind, isList, KIND_KEYS, KIND_NAMES, KINDS, LISTS, ONE, SOON, type ItemSet, type Kind, type Kinds, type ListKind, type ListRule, type Lists, type One, type OneKind } from "./kinds";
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

export { kindNow, type Slot };

/* the number of the last change each value is from: an answer that took longer never puts an older one back */
let revs: Partial<Record<Kind, number>> = {};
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
  for (const m of [readAt, queue, showing, onWay, rereading, unanswered]) m.clear();
  together = null;
  firstDesignWaits = false;
  clearSlots();
  EVERY_KIND.forEach((k) => drawn.add(k));
}

/* closed here by his first design, which the server may not have yet: until then it would say the store is open */
let firstDesignWaits = false;
function pauseWaits() {
  if (firstDesignWaits && !waitingKeys().has("seen-storefront")) firstDesignWaits = false;
  return firstDesignWaits;
}
/* an answer of this number says something of the kind that this page did not know already */
const newer = (k: Kind, rev: number) => rev >= (revs[k] ?? 0) && !(k === "pause" && pauseWaits());

/* ---------------- reading ---------------- */

function take(read: Read) {
  for (const k of EVERY_KIND) {
    const value = read.values[k];
    if (!value || !newer(k, read.rev)) continue;
    revs[k] = read.rev;
    set(k, { state: "ready", value, v: read.versions[k] ?? null });
  }
  for (const k of read.same) if (newer(k, read.rev)) revs[k] = read.rev;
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
const SMALL: readonly Kind[] = KIND_NAMES.filter((k) => !KINDS[k].asked && !SOON.includes(k));
const onWay = new Map<Kind, Promise<void>>();
/* those asked for in this moment, before their one request goes */
let together: { kinds: Set<Kind>; job: Promise<void> } | null = null;

async function readThese(kinds: Set<Kind>): Promise<void> {
  const mine = turn;
  await null;
  if (mine !== turn) return;
  together = null;
  const have = Object.fromEntries([...kinds].flatMap((k) => (slot(k).state === "ready" && slot(k).v !== null ? [[k, slot(k).v]] : []))) as Partial<Record<Kind, string>>;
  const read = await backend().read([...kinds], have);
  if (mine !== turn) return;
  for (const k of kinds) {
    onWay.delete(k);
    readAt.set(k, Date.now());
  }
  if (read) take(read);
  for (const k of kinds) if (slot(k).state === "loading") set(k, { state: "failed" });
  retryLater();
  tell();
}
/** Asks for these; one already on its way is waited for */
async function ask(kinds: readonly Kind[]): Promise<void> {
  const jobs = new Set<Promise<void>>();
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
  await Promise.all(jobs);
}
/** Asks for the store's values again: these, or those this page has asked for. The ones shown stay while it asks, and when
    it can't be reached. */
export function reload(kinds: readonly Kind[] = [...asked]): Promise<void> {
  kinds.forEach((k) => asked.add(k));
  return ask(kinds);
}
/* after a change made elsewhere: an ask already on its way may have been answered before it */
async function again(kinds: readonly Kind[] = [...asked]) {
  const mine = turn;
  await Promise.all(kinds.map((k) => onWay.get(k)));
  if (mine === turn) await ask(kinds);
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
  window.addEventListener(DESIGN_KEPT, () => void again());
  window.addEventListener("online", () => anyOpen() && void reload());
  /* a guest's store is this browser's own */
  window.addEventListener("storage", (e) => !onServer() && storageEventIs(e, ...KIND_KEYS) && void again());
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
  /** what this change makes of the values the page has, when its answer does not carry them */
  mine?: (had: Partial<Kinds>, r: { now: number; data: Record<string, unknown> }) => Partial<Kinds>;
  /** how long an answer may take: 15 s, a list's 90 s */
  wait?: number;
  /** the page closes: sent once */
  leaving?: boolean;
};
const NOTHING: Outcome = { result: "ok", data: {} };

const rereading = new Map<Kind, Promise<void>>();
/* What a change's answer makes of the values here. One it can't bring up to date is read again. */
function apply(said: Said, data: Record<string, unknown>, mine: SendOptions["mine"]) {
  const kinds = EVERY_KIND.filter((k) => said.versions[k] && newer(k, said.rev));
  const fits = kinds.filter((k) => slot(k).state === "ready" && slot(k).v === said.versions[k]?.from);
  const his = mine?.(Object.fromEntries(fits.map((k) => [k, slot(k).value])), { now: said.now, data }) ?? {};
  const old: Kind[] = [];
  for (const k of kinds) {
    const to = said.versions[k]?.to ?? null;
    let value = said.values[k];
    if (!value && fits.includes(k)) value = (his[k] ?? (isList(k) && said.items[k] ? withItems(k, slot(k).value as never, said.items[k] as never) : undefined)) as typeof value;
    if (!value && slot(k).state !== "ready") continue;
    if (value) {
      revs[k] = said.rev;
      set(k, { state: "ready", value, v: to });
    } else if (slot(k).v !== to) old.push(k);
  }
  if (!old.length) return;
  const job = again(old).then(() => old.forEach((k) => rereading.get(k) === job && rereading.delete(k)));
  old.forEach((k) => rereading.set(k, job));
}

type Sending = Pick<SendOptions, "also" | "mine" | "wait" | "leaving">;
/* Sends it now: its place in the line is `inLine`'s. */
async function post(ops: readonly Op[], o: Sending, anew = false): Promise<Outcome> {
  const mine = turn;
  const known = Math.max(0, ...Object.values(revs));
  const { outcome, said } = await backend().send(ops, { wait: o.wait, leaving: o.leaving, anew });
  /* signed out, or another account, meanwhile */
  if (mine !== turn) return { result: "refused" };
  /* The first answer of the same words, from before what this page knows: what they did then may have been changed since,
     so they are a new change. (Done again, an op that is `once` would be another one.) */
  if (!anew && outcome.result === "ok" && said && said.rev < known && !ops.some((op) => opRule(op.kind, op.op)?.once)) return post(ops, o, true);
  if (said) {
    if (outcome.result === "ok") apply(said, outcome.data, o.mine);
    else apply(said, {}, undefined);
    const wrote = EVERY_KIND.filter((k) => said.versions[k] && said.versions[k]?.from !== said.versions[k]?.to);
    if (outcome.result === "ok" && wrote.length) others?.postMessage(wrote);
  }
  /* kept, but a picture it names is gone from the server: said (SaveNotice.tsx), and the same file chosen again is sent */
  if (outcome.result === "ok" && outcome.gone?.length) {
    const { gone } = outcome;
    window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "picture-gone" }));
    void import("../media").then((m) => m.forgetSent(gone));
  }
  return outcome;
}
/* A change waits for those of its kinds still on their way. It never throws. */
function inLine(kinds: readonly Kind[], show: Shown | null, run: () => Promise<Outcome>): Promise<Outcome> {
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
    if (mine !== turn) return { result: "refused" };
    return run().catch((e) => {
      console.error("[store] a change", e);
      return { result: "offline" };
    });
  };
  const job: Promise<Outcome> = sent().then((outcome) => {
    if (mine !== turn) return { result: "refused" };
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
const kindsOf = (ops: readonly Op[]) => [...new Set(ops.map((o) => o.kind))];
const shown = <K extends Kind>(kind: K, show: SendOptions<K>["show"]): Shown | null => (show ? { kind, show } : null);

/** Sends what he changed between `saw` and `now` (the fields that differ, nothing else), after a change of the same kind
    still on its way */
export function change<K extends OneKind>(kind: K, saw: One[K], now: One[K], o: SendOptions<K> = {}): Promise<Outcome> {
  const diff = changed(kind, saw, now);
  if (!diff) return Promise.resolve(NOTHING);
  const ops: Op[] = [{ op: "set", kind, id: ONE, ...diff }, ...(o.also ?? [])];
  const show = o.show ?? ((v: Kinds[K]) => withFields(kind, v as One[K], diff.set) as Kinds[K]);
  return inLine(kindsOf(ops), { kind, show, set: diff.set }, () => post(ops, o));
}

/** Sends these ops in one request: all of them are done or none. `show` is of the first one's kind. */
export function send(ops: readonly [Op, ...Op[]], o: SendOptions = {}): Promise<Outcome> {
  const all = [...ops, ...(o.also ?? [])];
  all.forEach((x) => unanswered.delete(keyOfItem(x.kind, x.id)));
  return inLine(kindsOf(all), shown(ops[0].kind, o.show), () => post(all, o));
}

/* A Save of an item that had no answer, twice: it may have been done. Its same words again are the same request. Other
   words go after it: it is sent first, as it was, and they are built on what it gave (`had`). In this page's memory only;
   any other change of the item lets it go. */
type Item = { id: string | number };
type Unanswered = { ops: readonly Op[]; had?: Item };
const unanswered = new Map<string, Unanswered>();
const keyOfItem = (kind: Kind, id: string | number) => `${kind}/${id}`;

async function save(key: string, kind: ListKind, typed: Op | null, rest: (had: Item, lost: Op) => Op | null, o: Sending): Promise<Outcome> {
  let also = o.also ?? [];
  const lost = unanswered.get(key);
  let op = typed;
  let first = NOTHING;
  if (lost && !(typed && same(lost.ops, [typed, ...also]))) {
    let { had } = lost;
    if (!had) {
      first = await post(lost.ops, o);
      if (first.result === "offline") return first;
      const { id } = lost.ops[0];
      const items: readonly { id: string; value: unknown }[] = (first.result === "ok" && first.items?.[kind]) || [];
      had = ((items.find((x) => x.id === id) ?? items[0])?.value ?? undefined) as Item | undefined;
    }
    /* refused: his words go as he typed them */
    if (had) {
      op = rest(had, lost.ops[0]);
      also = also.filter((x) => !lost.ops.some((y) => same(x, y)));
      unanswered.set(key, { ops: lost.ops, had });
    } else unanswered.delete(key);
  }
  const ops = op ? [op, ...also] : also;
  if (!ops.length) {
    unanswered.delete(key);
    return first;
  }
  const mine = turn;
  const r = await post(ops, o);
  if (mine !== turn) return r;
  const now = unanswered.get(key);
  if (r.result === "offline") unanswered.set(key, { ops });
  /* a new one that is made already stays known until its form is done: added again it would be two */
  else if (r.result === "changed" && now?.had && typed?.op === "add") {
    const there = r.items?.[kind]?.[0]?.value as Item | null | undefined;
    if (there) unanswered.set(key, { ops: now.ops, had: there });
    else unanswered.delete(key);
  } else if (r.result !== "refused" || !now?.had) unanswered.delete(key);
  return r;
}
const pick = (v: object, fields: readonly string[]) => Object.fromEntries(fields.map((f) => [f, (v as Record<string, unknown>)[f] ?? undefined]));

/** Adds an item, in front or as the `last`. `id`: its form's tempId(), the same for each Save of that form. */
export function addItem<K extends ListKind>(kind: K, id: string, value: Partial<Lists[K]>, { last, ...o }: SendOptions<K> & { last?: true } = {}): Promise<Outcome> {
  const op: Op = { op: "add", kind, id, value, ...(last ? { last } : {}) };
  const rest = (had: Item, lost: Op): Op | null => {
    const fields = [...Object.keys(lost.op === "add" ? (lost.value as object) : (lost.set as object)), ...Object.keys(value)];
    const diff = itemDiff(kind, had as Lists[K], { ...had, ...pick(value, fields) } as Lists[K]);
    return diff && { op: "set", kind, id: String(had.id), ...diff };
  };
  return inLine(kindsOf([op, ...(o.also ?? [])]), shown(kind, o.show), () => save(keyOfItem(kind, id), kind, op, rest, o));
}

/** Sends what he changed of an item between `saw` and `now`. `more`: what his Save says beside the fields (the list's own
    `diff`). */
export function setItem<K extends ListKind>(kind: K, saw: Lists[K], now: Lists[K], { more, ...o }: SendOptions<K> & { more?: unknown } = {}): Promise<Outcome> {
  const key = keyOfItem(kind, now.id);
  const diff = itemDiff(kind, saw, now, more);
  if (!diff && !unanswered.has(key)) return Promise.resolve(NOTHING);
  const op = (part: ItemSet | null): Op | null => part && { op: "set", kind, id: String(now.id), ...part };
  const rule: ListRule<Lists[K]> = LISTS[kind];
  const rest = (had: Item, { was, set }: Op): Op | null => {
    if (rule.onTop) return op(rule.onTop({ was, set } as ItemSet, had as Lists[K], saw, now, more));
    const fields = Object.keys({ ...(set as object), ...diff?.set });
    return op(itemDiff(kind, had as Lists[K], { ...had, ...pick(now, fields) } as Lists[K], more));
  };
  return inLine(kindsOf([{ kind } as Op, ...(o.also ?? [])]), shown(kind, o.show), () => save(key, kind, op(diff), rest, o));
}

/** Deletes an item, shown so at once; restoreItem brings it back to its place for a day. `was` (the Undo of an add): only
    while it is still as he left it. */
export function removeItem(kind: ListKind, id: string | number, was?: object): Promise<Outcome> {
  const show = (list: Kinds[Kind]) => (list as Item[]).filter((x) => x.id !== id) as Kinds[Kind];
  return send([{ op: "remove", kind, id: String(id), ...(was ? { was } : {}) }], { show });
}
export const restoreItem = (kind: ListKind, id: string | number): Promise<Outcome> => send([{ op: "restore", kind, id: String(id) }]);

/** The change of this kind still on its way, for a page opened again meanwhile that shows what became of it */
export const onItsWay = (kind: Kind): Promise<Outcome> | null => queue.get(kind) ?? null;
/** A change is on its way */
export const changing = (): boolean => queue.size > 0;
/** Waits for all of them, also those made meanwhile */
export async function changesDone(): Promise<void> {
  while (changing()) await Promise.all(queue.values());
}

/** What an Undo made of a change says (undo.ts). `said`: a kind's own words for a refusal, by its code. */
export const undone = (o: Outcome, said?: Record<string, (l: Lang) => string>): boolean | "offline" | "refused" | { why: (l: Lang) => string } =>
  o.result === "ok" ? true : o.result === "changed" ? false : o.result === "refused" && o.code && said && Object.hasOwn(said, o.code) ? { why: said[o.code] } : o.result;

/** The design is saved for the first time (Designer.tsx): the store is closed until he opens it, shown so at once. For a
    real store the server says so itself, once it kept the design (DESIGN_KEPT). */
export function closedByFirstDesign() {
  closeHere();
  firstDesignWaits = true;
  asked.add("pause");
  set("pause", { state: "ready", value: { on: true, ready: true }, v: null });
  tell();
}
