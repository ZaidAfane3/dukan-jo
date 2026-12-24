import { VALUE_MAX } from "../listMerge";
import type { readyToSell } from "../safeOrder";
import { applyChange, readChange, type Change } from "./apply";
import { categoryOps, productHolder } from "./categories";
import { HOLDERS, renameCategories } from "./categoryNames";
import { designOps, draftOps, pagesOps, themesOps, type DesignFacts } from "./design";
import { draftHolder, draftOps as igDraftOps, type DraftFacts } from "./igDraft";
import { applySet, groupsDiff, hasExactly, isObject, same, TEMP_ID, tempId, wholeGroups, withSet } from "./item";
import { addOrder } from "./manualOrder";
import { orderOps, type OrderFacts } from "./ownOrders";
import { previewOrder } from "./previewOrder";
import { isKind, isList, isRemoved, itemOf, keyOf, KINDS, LISTS, listOf, readKind, rowsOf, type ItemSet, type Kind, type Kinds, type ListKind, type ListRule, type Lists, type One, type OneKind, type Row } from "./kinds";
import { productOps, type ProductFacts } from "./products";
import { setupOps } from "./setup";

export { applySet, tempId };

/* WHAT CAN BE DONE, one op at a time: the same for the server (server/store/change.ts), the tour and the guest's store
   (backend.ts). An op works on the saved values it is handed (`Held`) and asks nothing else; what only the server knows
   comes in `ctx.facts`. */

export type Op = { op: string; kind: Kind; id: string; [part: string]: unknown };

/** The saved values a change works on. The server reads each once under the locks, the tour from this browser. Written
    once, at the end. */
export type Held = {
  value: <K extends OneKind>(kind: K) => Promise<One[K]>;
  setValue: <K extends OneKind>(kind: K, v: One[K]) => void;
  /** a list as saved, the removed ones too */
  rows: (kind: ListKind) => Promise<readonly Row[]>;
  /** a changed item is a new object, the others the same ones */
  setRows: (kind: ListKind, rows: readonly Row[]) => void;
  /** a saved text as the ops before left it, also the server's own numbers (SERVER_KEYS) */
  text: (key: string) => Promise<string | null>;
  put: (key: string, text: string) => void;
};

/** What decides whether a store can sell (safeOrder.ts readyToSell) */
export type SellPlatform = Parameters<typeof readyToSell>[1];
/** What Bastah has on, read before the change starts. Each step adds its lines. */
export type Facts = {
  platform?: SellPlatform;
  design?: DesignFacts;
  /** Diwan has report files on */
  files?: boolean;
} & ProductFacts & DraftFacts & OrderFacts;
export type Ctx = { now: number; facts: Facts };
/** `outcomes`: only the ids that were not simply done, each with a word (sent as { word: ids }) */
export type Did = { outcomes?: Record<string, string>; data?: Record<string, unknown> };
export type Not = { no: "changed" | "invalid" | (string & {}); id?: string; more?: Record<string, unknown> };
export type OpRule = {
  /** the op as it was sent, exactly its parts; else null (`op`, `kind` and `id` are looked at already: readOp) */
  read: (v: Row) => Op | null;
  /** pure: only `held` and `ctx` */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-invalid-void-type
  run: (held: Held, op: any, ctx: Ctx) => Promise<Did | Not | void>;
  /** done again it would be another one: the first answer is always the right one */
  once?: true;
  /** this one says by how much, not how many: done again on what it did already, it counts twice */
  counts?: (op: Op) => boolean;
};

/** A step's own ops, before the ones below. One value: "set" is there by itself when it has fields. A list with groups:
    add, set, remove, restore. */
export const OPS: { readonly [K in Kind]?: Readonly<Record<string, OpRule>> } = {
  setup: setupOps,
  discounts: { categories: renameCategories },
  design: designOps,
  draft: draftOps,
  pages: pagesOps,
  themes: themesOps,
  products: productOps,
  categories: categoryOps([productHolder, draftHolder, ...HOLDERS]),
  igDraft: igDraftOps,
  orders: { ...orderOps, add: addOrder, preview: previewOrder },
};

const setOne: OpRule = {
  read: readChange,
  async run(held, op: Change) {
    const now = await held.value(op.kind);
    const next = applyChange(now, op);
    if (next === "changed") return { no: "changed" };
    if (next !== now) held.setValue(op.kind, next);
  },
};

type Item = { id: string | number };
const ruleOf = (kind: ListKind) => LISTS[kind] as unknown as ListRule<Item>;
type ListOp<P = object> = P & { op: string; kind: ListKind; id: string };
/* the row with this id: its place (-1: none), and the item in it when it is one that is shown */
async function find(held: Held, op: ListOp) {
  const rows = await held.rows(op.kind);
  const at = rows.findIndex((r) => String(r.id) === op.id);
  return { rows, at, item: at < 0 ? null : (itemOf(op.kind, rows[at]) as Item | null) };
}
const withRow = (rows: readonly Row[], at: number, row: Row) => rows.map((r, i) => (i === at ? row : r));

const LIST_OPS: Readonly<Record<string, OpRule>> = {
  add: {
    once: true,
    read(v) {
      const op = v as ListOp<Op>;
      if (!hasExactly(v, ["op", "kind", "id", "value"], ["last"]) || !TEMP_ID.test(op.id) || (Object.hasOwn(v, "last") && v.last !== true) || !isObject(v.value)) return null;
      const known: string[] = ruleOf(op.kind).groups.flat();
      const named = Object.keys(v.value);
      return named.length && named.every((f) => known.includes(f)) ? op : null;
    },
    async run(held, op: ListOp<{ value: Row; last?: true }>, { now }) {
      const rule = ruleOf(op.kind);
      const { rows, at, item: there } = await find(held, op);
      const item = withSet(rule, { id: rule.newId ? rule.newId(rows, now) : op.id }, op.value);
      if (!item) return { no: "invalid" };
      /* the same one sent again. What the server set on it is no difference. */
      if (at >= 0) return there && Object.keys(op.value).every((f) => same((there as Row)[f], (item as Row)[f])) ? undefined : { no: "changed" };
      const row = (rule.settle ? rule.settle(item, now) : item) as Row;
      let shown = 0;
      const next = op.last ? [...rows, row] : [row, ...rows];
      held.setRows(op.kind, rule.most === undefined ? next : next.filter((r) => isRemoved(r) || ++shown <= (rule.most as number)));
    },
  },
  set: {
    read: (v) => (hasExactly(v, ["op", "kind", "id", "was", "set"]) && isObject(v.was) && isObject(v.set) && wholeGroups(ruleOf(v.kind as ListKind), v.was, v.set) ? (v as Op) : null),
    async run(held, op: ListOp<ItemSet>) {
      const { rows, at, item } = await find(held, op);
      if (!item) return { no: "changed" };
      const next = applySet(ruleOf(op.kind), item, op.was, op.set);
      if (typeof next === "string") return { no: next };
      if (next !== item) held.setRows(op.kind, withRow(rows, at, next as Row));
    },
  },
  remove: {
    read: (v) => (hasExactly(v, ["op", "kind", "id"], ["was"]) && (!Object.hasOwn(v, "was") || isObject(v.was)) ? (v as Op) : null),
    async run(held, op: ListOp<{ was?: Row }>, { now }) {
      const { rows, at, item } = await find(held, op);
      if (!item) return;
      const was = op.was ?? {};
      if (Object.keys(was).some((f) => !same((item as Row)[f], was[f]))) return { no: "changed" };
      held.setRows(op.kind, withRow(rows, at, { ...rows[at], removed: now }));
    },
  },
  restore: {
    read: (v) => (hasExactly(v, ["op", "kind", "id"]) ? (v as Op) : null),
    async run(held, op: ListOp) {
      const { rows, at } = await find(held, op);
      if (at < 0) return { no: "changed" };
      if (!isRemoved(rows[at])) return;
      const { removed: _, ...row } = rows[at];
      held.setRows(op.kind, withRow(rows, at, row));
    },
  },
};

const own = (table: Readonly<Record<string, OpRule>> | undefined, op: string) => (table && Object.hasOwn(table, op) ? table[op] : null);
/** The rule of an op, or null when the kind has no such op */
export function opRule(kind: Kind, op: string): OpRule | null {
  const mine = own(OPS[kind], op);
  if (mine) return mine;
  if (isList(kind)) return LISTS[kind].groups.length ? own(LIST_OPS, op) : null;
  return op === "set" && KINDS[kind].fields.length ? setOne : null;
}

/** An op as it was sent, or null when it is not one: an unknown kind or op, a part too many or too few, a field a page
    may not set */
export function readOp(v: unknown): Op | null {
  if (!isObject(v) || typeof v.op !== "string" || !isKind(v.kind) || typeof v.id !== "string" || !v.id) return null;
  return opRule(v.kind, v.op)?.read(v) ?? null;
}

/** The ops done on `held`, one after the other. Not done (`no`): nothing of `held` may be written. `id`: of the op that
    could not be done. */
export async function runOps(held: Held, ops: readonly Op[], ctx: Ctx): Promise<Did | Not> {
  const did: Did = {};
  for (const op of ops) {
    const rule = opRule(op.kind, op.op);
    if (!rule) return { no: "invalid", id: op.id };
    const r = await rule.run(held, op, ctx);
    if (!r) continue;
    if ("no" in r) return { id: op.id, ...r };
    if (r.outcomes) did.outcomes = { ...did.outcomes, ...r.outcomes };
    if (r.data) did.data = { ...did.data, ...r.data };
  }
  return did;
}

const DAY = 24 * 60 * 60_000;
/* A list as it is written: without the ones removed longer than they can come back, and without any removed one when
   there is no room for them. Still too long (VALUE_MAX): the one who writes says so. */
function listText(kind: ListKind, rows: readonly Row[], now: number): string {
  const keep = LISTS[kind].keepMs ?? DAY;
  const text = JSON.stringify(rows.filter((r) => !isRemoved(r) || now - r.removed <= keep));
  return text.length > VALUE_MAX ? JSON.stringify(rows.filter((r) => !isRemoved(r))) : text;
}

/** The items a request changed: `at`, the place among those shown (-1: it is not there); a null `value`: gone */
export type Items = { [K in ListKind]?: { id: string; at: number; value: Lists[K] | null }[] };
type Touched<K extends ListKind> = { id: string; before: Lists[K] | null; next: Lists[K] | null };
export type Holding = Held & {
  /** a kind as it was saved, before any of it */
  was: <K extends Kind>(kind: K) => Promise<Kinds[K]>;
  /** the items of a list that are not as they were saved */
  touched: <K extends ListKind>(kind: K) => Touched<K>[];
  /** what is to be written when all is done, with what was saved before; nothing else is ever changed */
  written: () => Promise<{ key: string; was: string | null; text: string }[]>;
};
/** `Held` over the saved texts, each read once with `read` */
export function holdOver(read: (key: string) => Promise<string | null>, now: number): Holding {
  const saved = new Map<string, string | null>();
  const texts = new Map<string, string>();
  /* read out of their texts: a value, or a list's rows, as saved and as they are now. `waiting`: changed, not made a text
     again yet. */
  const first = new Map<Kind, unknown>();
  const open = new Map<Kind, unknown>();
  const waiting = new Set<Kind>();
  const load = async (key: string) => {
    if (!saved.has(key)) saved.set(key, await read(key));
    return texts.get(key) ?? saved.get(key) ?? null;
  };
  const from = (kind: Kind, text: string | null): unknown => (isList(kind) ? rowsOf(text) : readKind(kind, text));
  const asSaved = async (kind: Kind): Promise<unknown> => {
    await load(keyOf(kind));
    if (!first.has(kind)) first.set(kind, from(kind, saved.get(keyOf(kind)) ?? null));
    return first.get(kind);
  };
  const opened = async (kind: Kind): Promise<unknown> => {
    if (!open.has(kind)) {
      const was = await asSaved(kind);
      const text = texts.get(keyOf(kind));
      open.set(kind, text === undefined ? was : from(kind, text));
    }
    return open.get(kind);
  };
  const change = (kind: Kind, v: unknown) => {
    open.set(kind, v);
    waiting.add(kind);
  };
  const close = () => {
    for (const k of waiting) texts.set(keyOf(k), isList(k) ? listText(k, open.get(k) as Row[], now) : (KINDS[k].write as (v: unknown) => string)(open.get(k)));
    waiting.clear();
  };
  return {
    value: (kind) => opened(kind) as Promise<One[typeof kind]>,
    setValue: change,
    rows: (kind) => opened(kind) as Promise<readonly Row[]>,
    setRows: change,
    text: (key) => {
      close();
      return load(key);
    },
    put(key, text) {
      close();
      texts.set(key, text);
      for (const k of open.keys()) if (keyOf(k) === key) open.delete(k);
    },
    async was(kind) {
      const k: Kind = kind;
      const v = await asSaved(k);
      return (isList(k) ? listOf(k, v as Row[]) : v) as Kinds[typeof kind];
    },
    touched<K extends ListKind>(kind: K) {
      const before = (first.get(kind) ?? []) as Row[];
      const after = (open.get(kind) ?? before) as Row[];
      const [had, stays] = [new Set(before), new Set(after)];
      const gone = new Map(before.filter((r) => !stays.has(r)).map((r) => [String(r.id), r]));
      const out: Touched<K>[] = [];
      const say = (id: string, a: Row | undefined, b: Row | null) => {
        const x = { id, before: a ? itemOf(kind, a) : null, next: b && itemOf(kind, b) };
        if ((x.before || x.next) && !(a && b && same(a, b))) out.push(x);
      };
      for (const r of after) {
        if (had.has(r)) continue;
        const id = String(r.id);
        say(id, gone.get(id), r);
        gone.delete(id);
      }
      gone.forEach((r, id) => say(id, r, null));
      return out;
    },
    async written() {
      close();
      const out = [];
      for (const [key, text] of texts) {
        await load(key);
        const was = saved.get(key) ?? null;
        if (text !== was) out.push({ key, was, text });
      }
      return out;
    },
  };
}

/** A kind as a request leaves it */
export async function kindIn<K extends Kind>(held: Held, kind: K): Promise<Kinds[K]> {
  const k: Kind = kind;
  return (isList(k) ? listOf(k, await held.rows(k)) : await held.value(k)) as Kinds[K];
}

/** What a done request says of the items of the lists it named. A list is left out when these don't make it from the one
    before: items it did not touch changed their order. */
export async function itemsOf(held: Holding, ops: readonly Op[]): Promise<Items> {
  const out: Record<string, unknown> = {};
  for (const kind of new Set(ops.map((o) => o.kind))) {
    if (!isList(kind)) continue;
    const rows = await held.rows(kind);
    const list = listOf(kind, rows);
    const before = (await held.was(kind)).map((x) => String(x.id));
    const after = list.map((x) => String(x.id));
    const [had, has] = [new Set(before), new Set(after)];
    if (before.filter((id) => has.has(id)).join() !== after.filter((id) => had.has(id)).join()) continue;
    /* one that was as he wants it already is said too: his page may not know */
    const named = ops.filter((o) => o.kind === kind && rows.some((r) => String(r.id) === o.id)).map((o) => o.id);
    out[kind] = [...new Set([...held.touched(kind).map((x) => x.id), ...named])].map((id) => {
      const at = after.indexOf(id);
      return { id, at, value: list[at] ?? null };
    });
  }
  return out;
}
/** The list of a page with these items put in it, taken off or in their new place */
export function withItems<K extends ListKind>(kind: K, list: Lists[K][], items: NonNullable<Items[K]>): Lists[K][] {
  const rule: ListRule<Lists[K]> = LISTS[kind];
  const named = new Set(items.map((x) => x.id));
  const next = list.filter((x) => !named.has(String(x.id)));
  for (const x of [...items].sort((a, b) => a.at - b.at)) if (x.value) next.splice(x.at, 0, x.value as Lists[K]);
  return rule.tidy ? rule.tidy(next) : next;
}

/** What "changed" says of an op that could not be done: its value, or the item `id` in its list, as saved, whole */
export async function savedNow(held: Holding, op: Op, id: string): Promise<{ values: Partial<Kinds> } | { items: Items }> {
  if (!isList(op.kind)) return { values: { [op.kind]: await held.was(op.kind) } };
  const list = await held.was(op.kind);
  const at = list.findIndex((x) => String(x.id) === id);
  return { items: { [op.kind]: [{ id, at, value: list[at] ?? null }] } };
}

/** What a form of an item sends: the groups he changed since `saw`, or null. `more`: what his Save says beside the fields
    (the list's own `diff`). */
export function itemDiff<K extends ListKind>(kind: K, saw: Lists[K], now: Lists[K], more?: unknown): ItemSet | null {
  const rule: ListRule<Lists[K]> = LISTS[kind];
  return rule.diff ? rule.diff(saw, now, more) : groupsDiff(rule, saw, now);
}

/** An item's form after its change met a newer one ("changed"): the groups he changed since `was` stay, the rest is as it
    is `now`, so his next save sends only his own groups again */
export function itemOnTop<K extends ListKind>(kind: K, was: Lists[K], mine: Lists[K], now: Lists[K]): Lists[K] {
  const rule: ListRule<Lists[K]> = LISTS[kind];
  const his = groupsDiff(rule, was, mine);
  return his ? { ...now, ...Object.fromEntries(Object.keys(his.set).map((f) => [f, mine[f as keyof Lists[K]]])) } : now;
}
