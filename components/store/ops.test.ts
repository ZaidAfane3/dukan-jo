/* What can be done to the saved values, the same on the server, in the tour and in a guest's browser: each list op, one
   thing after the other or none, and what is written in the end. */
import { beforeEach, describe, expect, it } from "vitest";
import { VALUE_MAX } from "../listMerge";
import type { Reminder } from "../records";
import { applySet, holdOver, itemDiff, itemOnTop, itemsOf, OPS, opRule, readOp, runOps, savedNow, tempId, withItems, type Op, type OpRule } from "./ops";
import { LISTS, readKind, type Kind, type ListKind, type ListRule, type Lists, type Row } from "./kinds";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60_000;

/* a list made for these tests: ids that are words, a field only the server sets, fields that travel together */
type Note = { id: string; text: string; from?: string; to?: string; pct?: number; tags?: string[]; made: number };
const notes: ListRule<Note> = {
  key: "seen-example-notes",
  clean: (x) =>
    typeof x.id !== "string" || typeof x.text !== "string" || !x.text
      ? null
      : {
          id: x.id,
          text: x.text,
          ...(typeof x.from === "string" && x.from ? { from: x.from } : {}),
          ...(typeof x.to === "string" && x.to ? { to: x.to } : {}),
          ...(typeof x.pct === "number" ? { pct: Math.min(100, x.pct) } : {}),
          ...(Array.isArray(x.tags) && x.tags.length ? { tags: x.tags as string[] } : {}),
          made: typeof x.made === "number" ? x.made : 0,
        },
  groups: [["text"], ["from", "to"], ["pct"], ["tags"]],
  settle: (n, now) => ({ ...n, made: now }),
  most: 3,
};
const example: Record<string, unknown> = LISTS;
example.notes = notes;
const N = "notes" as Kind;
const L = "notes" as ListKind;
const NOTES = notes.key;
const REM = LISTS.reminders.key;

/* what is saved, and a request on it: read as the server reads it, done whole or not at all */
let saved: Record<string, string>;
let reads: string[];
const hold = (now = NOW) => holdOver(async (key) => (reads.push(key), saved[key] ?? null), now);
async function ask(asked: Record<string, unknown>[], now = NOW) {
  const ops = (JSON.parse(JSON.stringify(asked)) as unknown[]).map(readOp);
  if (ops.some((o) => !o)) return "not an op";
  const held = hold(now);
  const r = await runOps(held, ops as Op[], { now, facts: {} });
  if ("no" in r) return r;
  const out = await held.written();
  for (const w of out) saved[w.key] = w.text;
  return out.length ? { ...r, wrote: out.map((w) => w.key) } : r;
}
const list = () => readKind(L, saved[NOTES] ?? null) as unknown as Note[];
const rows = () => JSON.parse(saved[NOTES]) as Row[];
const ids = () => list().map((n) => n.id);
const add = (id: string, value: object, more: object = {}) => ({ op: "add", kind: N, id, value, ...more });
const set = (id: string, was: object, to: object) => ({ op: "set", kind: N, id, was, set: to });
const done = { wrote: [NOTES] };
const [A, B, C] = ["naaaaaaaa", "nbbbbbbbb", "ncccccccc"];

beforeEach(async () => {
  saved = {};
  reads = [];
  Reflect.deleteProperty(OPS, "notes");
  for (const id of [C, B, A]) await ask([add(id, { text: id })], NOW - 1000);
  reads = [];
});

describe("a list", () => {
  it("add: in front, or at the end, with what the server sets on it", async () => {
    saved = {};
    expect(await ask([add(A, { text: "a" })])).toEqual(done);
    expect(await ask([add(B, { text: "b", from: null })])).toEqual(done);
    expect(await ask([add(C, { text: "c" }, { last: true })])).toEqual(done);
    expect(list()).toEqual([{ id: B, text: "b", made: NOW }, { id: A, text: "a", made: NOW }, { id: C, text: "c", made: NOW }]);
  });

  it("add sent twice is one, and its id taken by something else is refused", async () => {
    const again = add(A, { text: A });
    expect(await ask([again], NOW + 5)).toEqual({});
    expect(list()).toHaveLength(3);
    expect(await ask([add(A, { text: "other" })])).toEqual({ no: "changed", id: A });
    await ask([{ op: "remove", kind: N, id: A }]);
    expect(await ask([again])).toEqual({ no: "changed", id: A });
  });

  it("add over the most it keeps: the oldest goes, the removed ones don't count", async () => {
    await ask([{ op: "remove", kind: N, id: B }]);
    expect(await ask([add("ndddddddd", { text: "d" })])).toEqual(done);
    expect(ids()).toEqual(["ndddddddd", A, C]);
    await ask([add("neeeeeeee", { text: "e" })]);
    expect(ids()).toEqual(["neeeeeeee", "ndddddddd", A]);
    expect(rows().some((r) => r.id === B && r.removed === NOW)).toBe(true);
  });

  it("add in a list with number ids: the next number, also after a removed one", async () => {
    const r = (id: string) => ({ op: "add", kind: "reminders", id, value: { name: "One", amount: 2, unit: 1, channel: 0, discount: 0, active: true }, last: true });
    saved[REM] = JSON.stringify([{ id: 4, name: "Four", amount: 1, removed: NOW }]);
    await ask([r(A)]);
    await ask([r(B)]);
    expect(readKind("reminders", saved[REM]).map((x) => x.id)).toEqual([5, 6]);
    expect(opRule("reminders", "add")?.once).toBe(true);
    expect(opRule("reminders", "set")?.once).toBeUndefined();
  });

  it("set: done, then there already, and refused when that group was changed elsewhere", async () => {
    const his = set(A, { text: A }, { text: "mine" });
    expect(await ask([his])).toEqual(done);
    expect(await ask([his])).toEqual({});
    expect(list()[0]).toEqual({ id: A, text: "mine", made: NOW - 1000 });
    expect(await ask([set(A, { text: A }, { text: "theirs" })])).toEqual({ no: "changed", id: A });
    /* another group: both stay */
    expect(await ask([set(A, { from: null, to: null }, { from: "1", to: "2" })])).toEqual(done);
    expect(await ask([set(A, { from: "0", to: "2" }, { from: "0", to: "3" })])).toEqual({ no: "changed", id: A });
    expect(list()[0]).toEqual({ id: A, text: "mine", from: "1", to: "2", made: NOW - 1000 });
  });

  it("set: an emptied field stays empty through a real request", async () => {
    await ask([set(A, { from: null, to: null }, { from: "1", to: "2" })]);
    const saw = list()[0];
    const now: Note = { ...saw, to: undefined };
    const diff = itemDiff(L, saw as never, now as never) as { was: object; set: object };
    expect(diff).toEqual({ was: { from: "1", to: "2" }, set: { from: "1", to: null } });
    expect(await ask([{ op: "set", kind: N, id: A, ...diff }])).toEqual(done);
    expect(list()[0]).toEqual({ id: A, text: A, from: "1", made: NOW - 1000 });
  });

  it("set: what the list would keep as something else is refused, never cut", async () => {
    expect(await ask([set(A, { pct: null }, { pct: 150 })])).toEqual({ no: "invalid", id: A });
    expect(await ask([set(A, { text: A }, { text: null })])).toEqual({ no: "invalid", id: A });
    expect(await ask([add("ndddddddd", { text: "d", pct: 150 })])).toEqual({ no: "invalid", id: "ndddddddd" });
    /* empty is no loss */
    expect(await ask([set(A, { tags: null }, { tags: [] })])).toEqual({});
  });

  it("set on one that is gone: changed", async () => {
    await ask([{ op: "remove", kind: N, id: A }]);
    expect(await ask([set(A, { text: A }, { text: "x" })])).toEqual({ no: "changed", id: A });
    expect(await ask([set("nzzzzzzzz", { text: "a" }, { text: "x" })])).toEqual({ no: "changed", id: "nzzzzzzzz" });
  });

  it("remove and restore, each twice: the same place, the same item", async () => {
    const before = list();
    expect(await ask([{ op: "remove", kind: N, id: B }])).toEqual(done);
    expect(await ask([{ op: "remove", kind: N, id: B }], NOW + 5)).toEqual({});
    expect(ids()).toEqual([A, C]);
    expect(await ask([{ op: "restore", kind: N, id: B }])).toEqual(done);
    expect(await ask([{ op: "restore", kind: N, id: B }])).toEqual({});
    expect(list()).toEqual(before);
  });

  it("remove with what he saw (the Undo of an add): refused when it was changed since", async () => {
    const was = list()[0];
    await ask([set(A, { text: A }, { text: "edited" })]);
    expect(await ask([{ op: "remove", kind: N, id: A, was }])).toEqual({ no: "changed", id: A });
    expect(await ask([{ op: "remove", kind: N, id: A, was: list()[0] }])).toEqual(done);
    expect(await ask([{ op: "remove", kind: N, id: A, was }])).toEqual({});
  });

  it("a removed one can come back for a day, and goes with the next write after it", async () => {
    await ask([{ op: "remove", kind: N, id: B }]);
    await ask([set(A, { text: A }, { text: "a" })], NOW + DAY);
    expect(rows().map((r) => r.id)).toEqual([A, B, C]);
    /* not written since: still there */
    expect(await ask([set(A, { text: "a" }, { text: "a" })], NOW + DAY + 1)).toEqual({});
    expect(rows()).toHaveLength(3);
    await ask([set(A, { text: "a" }, { text: "aa" })], NOW + DAY + 1);
    expect(rows().map((r) => r.id)).toEqual([A, C]);
    expect(await ask([{ op: "restore", kind: N, id: B }], NOW + DAY + 1)).toEqual({ no: "changed", id: B });
  });

  it("at the most a value may hold, the removed ones make room", async () => {
    const long = "x".repeat(VALUE_MAX / 2 - 1000);
    await ask([set(A, { text: A }, { text: long }), set(B, { text: B }, { text: long })]);
    await ask([{ op: "remove", kind: N, id: B }]);
    expect(rows()).toHaveLength(3);
    expect(await ask([set(C, { text: C }, { text: long })])).toEqual(done);
    expect(rows().map((r) => r.id)).toEqual([A, C]);
    /* nothing left to take out: as long as it is, for the one who writes to refuse */
    await ask([add("ndddddddd", { text: long })]);
    expect(saved[NOTES].length).toBeGreaterThan(VALUE_MAX);
  });

  it("the rows nobody touched are written back as they were, also one that can't be read", async () => {
    const odd = [{ id: "old", more: { x: 1 } }, { id: C, text: "c", unknown: 5 }];
    saved[NOTES] = JSON.stringify([{ id: A, text: "a" }, ...odd]);
    await ask([set(A, { text: "a" }, { text: "b" })]);
    expect(rows().slice(1)).toEqual(odd);
  });
});

describe("a request", () => {
  const goal = (was: number, to: number) => ({ op: "set", kind: "goal", id: "main", was: { amount: was }, set: { amount: to } });

  it("of two kinds is done whole or not at all, each value read once and written once", async () => {
    saved["seen-goal"] = "5";
    expect(await ask([goal(5, 6), set(A, { text: A }, { text: "1" }), set(A, { text: "1" }, { text: "2" }), goal(6, 7)])).toEqual({ wrote: ["seen-goal", NOTES] });
    expect(reads.sort()).toEqual([NOTES, "seen-goal"].sort());
    expect([saved["seen-goal"], list()[0].text]).toEqual(["7", "2"]);
    const before = { ...saved };
    expect(await ask([goal(7, 8), set(A, { text: "nothing like it" }, { text: "3" })])).toEqual({ no: "changed", id: A });
    expect(saved).toEqual(before);
  });

  it("is only an op with exactly its parts", () => {
    const good = [goal(1, 2), add(A, { text: "a" }), add(A, { text: "a" }, { last: true }), set(A, { from: "a", to: null }, { from: "b", to: null }), { op: "remove", kind: N, id: A }, { op: "remove", kind: N, id: "5", was: { id: 5, made: 3 } }, { op: "restore", kind: N, id: A }];
    for (const op of good) {
      expect(readOp(op), JSON.stringify(op)).toEqual(op);
      expect(readOp({ ...op, more: 1 }), JSON.stringify(op)).toBeNull();
    }
    const bad = [
      null, [], "add", {}, { ...good[4], kind: "nothing" }, { ...good[4], kind: "toString" }, { ...good[4], op: "toString" }, { ...good[4], op: "drop" }, { ...good[4], id: 5 }, { ...good[4], id: "" }, { ...good[5], was: [] },
      { ...goal(1, 2), op: "add" }, { ...goal(1, 2), id: "other" },
      add("5", { text: "a" }), add("N1234567890", { text: "a" }), add(A, {}), add(A, { text: "a", made: 1 }), add(A, { text: "a", id: "b" }), add(A, { text: "a" }, { last: false }), { op: "add", kind: N, id: A },
      set(A, { from: "a" }, { from: "b" }), set(A, { from: "a", to: "b" }, { from: "b" }), set(A, {}, {}), set(A, { made: 1 }, { made: 2 }), set(A, { text: "a" }, { pct: 1 }), { op: "set", kind: N, id: A, set: { text: "a" } },
    ];
    for (const op of bad) expect(readOp(op), JSON.stringify(op)).toBeNull();
  });

  it("a step's own op goes before the shared one, writes any kind, and says what was not simply done", async () => {
    const many: OpRule = {
      read: (v) => (Array.isArray(v.ids) ? (v as Op) : null),
      async run(held, op: Op & { ids: string[] }) {
        held.put("seen-example-last", String(Number((await held.text("seen-example-last")) ?? 0) + op.ids.length));
        held.setValue("goal", { amount: 9 });
        return { outcomes: { [op.ids[0]]: "gone" }, data: { text: await held.text("seen-goal") } };
      },
    };
    (OPS as Record<string, unknown>).notes = { many, remove: { read: () => null, run: async () => {} } satisfies OpRule };
    expect(readOp({ op: "remove", kind: N, id: A })).toBeNull();
    const two = ["x", "y"].map((x) => ({ op: "many", kind: N, id: "many", ids: [x] }));
    expect(await ask(two)).toEqual({ outcomes: { x: "gone", y: "gone" }, data: { text: "9" }, wrote: ["seen-example-last", "seen-goal"] });
    expect([saved["seen-example-last"], saved["seen-goal"]]).toEqual(["2", "9"]);
  });

  it("a kind with no fields for a page has only its own ops", () => {
    example.closed = { ...notes, groups: [] };
    expect(["add", "set", "remove", "restore"].map((op) => opRule("closed" as Kind, op))).toEqual([null, null, null, null]);
    delete example.closed;
  });

  it("a text put for a kind is what the next op reads of it", async () => {
    const held = hold();
    held.setValue("goal", { amount: 1 });
    held.put("seen-goal", "3");
    expect(await held.value("goal")).toEqual({ amount: 3 });
    held.setRows("reminders", []);
    expect(await held.text(REM)).toBe("[]");
    expect(await held.written()).toEqual([{ key: "seen-goal", was: null, text: "3" }, { key: REM, was: null, text: "[]" }]);
  });
});

describe("what is said of a request", () => {
  /* done, and what a page that had the list makes of it */
  async function said(asked: Record<string, unknown>[], had = list()) {
    const ops = asked.map(readOp) as Op[];
    const held = hold();
    expect(await runOps(held, ops, { now: NOW, facts: {} })).toEqual({});
    const items = (await itemsOf(held, ops)) as Record<string, { id: string; at: number; value: Note | null }[]>;
    const after = readKind(L, await held.text(NOTES)) as unknown as Note[];
    if (items.notes) expect(withItems(L, had as never[], items.notes as never), "a page with the list before it").toEqual(after);
    return { items: items.notes?.map((x) => [x.id, x.at, x.value?.text ?? null]), touched: held.touched(L).map((x) => [x.id, x.before && (x.before as unknown as Note).text, x.next && (x.next as unknown as Note).text]) };
  }
  const D = "ndddddddd";

  it("the items it changed, each at its place", async () => {
    expect(await said([set(B, { text: B }, { text: "b" })])).toEqual({ items: [[B, 1, "b"]], touched: [[B, B, "b"]] });
    expect(await said([{ op: "remove", kind: N, id: A }])).toEqual({ items: [[A, -1, null]], touched: [[A, A, null]] });
    /* one more than it keeps: the oldest goes too */
    expect(await said([add(D, { text: "d" })])).toEqual({ items: [[D, 0, "d"], [C, -1, null]], touched: [[D, null, "d"], [C, C, null]] });
    saved[NOTES] = JSON.stringify([rows()[0], { ...rows()[1], removed: NOW - 1 }, rows()[2]]);
    expect(await said([{ op: "restore", kind: N, id: B }, set(A, { text: A }, { text: "a" })])).toEqual({ items: [[A, 0, "a"], [B, 1, B]], touched: [[A, A, "a"], [B, null, B]] });
  });

  it("one that was as he wants it already is said too, for a page that did not know", async () => {
    expect(await said([set(A, { text: "old" }, { text: A })], [{ id: A, text: "old", made: 0 }, ...list().slice(1)])).toEqual({ items: [[A, 0, A]], touched: [] });
    expect(await said([{ op: "remove", kind: N, id: "nothing" }])).toEqual({ items: [], touched: [] });
  });

  it("nothing of a list whose order changed: it is to be read again", async () => {
    (OPS as Record<string, unknown>).notes = { turn: { read: (v) => v as Op, run: async (held, op) => held.setRows(op.kind, [...(await held.rows(op.kind))].reverse()) } satisfies OpRule };
    expect(await said([{ op: "turn", kind: N, id: "order" }])).toEqual({ items: undefined, touched: [] });
  });

  it("a text put in place of a list is compared item by item", async () => {
    const held = hold();
    held.put(NOTES, JSON.stringify([rows()[0], { ...rows()[1], text: "b" }]));
    await held.rows(L);
    expect(held.touched(L).map((x) => x.id)).toEqual([B, C]);
    expect((await held.was(L)).map((x) => x.id)).toEqual([A, B, C]);
  });

  it("not done: what is saved, not what the ops before it made of it", async () => {
    saved["seen-goal"] = "5";
    const held = hold();
    held.setValue("goal", { amount: 9 });
    held.setRows(L, []);
    const op = { op: "set", kind: "goal", id: "main" } as Op;
    expect(await savedNow(held, op, "main")).toEqual({ values: { goal: { amount: 5 } } });
    expect(await savedNow(held, { ...op, kind: N }, B)).toEqual({ items: { notes: [{ id: B, at: 1, value: list()[1] }] } });
    expect(await savedNow(held, { ...op, kind: N }, "gone")).toEqual({ items: { notes: [{ id: "gone", at: -1, value: null }] } });
  });
});

describe("a form of an item", () => {
  const was: Reminder = { id: 1, name: "First", amount: 2, unit: 0, channel: 0, discount: 0, active: true };

  it("sends the groups he changed, whole", () => {
    expect(itemDiff("reminders", was, { ...was })).toBeNull();
    expect(itemDiff("reminders", was, { ...was, amount: 3 })).toEqual({ was: { amount: 2, unit: 0 }, set: { amount: 3, unit: 0 } });
  });

  it("a list whose Save says more has its own", () => {
    example.more = { ...notes, diff: (_saw: Note, _now: Note, more?: unknown) => ({ was: {}, set: {}, more }) };
    expect(itemDiff("more" as ListKind, {} as Lists[ListKind], {} as Lists[ListKind], 5)).toEqual({ was: {}, set: {}, more: 5 });
    delete example.more;
  });

  it("met a newer one: his groups stay, the rest is as it is now", () => {
    const now = { ...was, name: "Theirs", unit: 1 as const, active: false };
    const mine = { ...was, amount: 9 };
    expect(itemOnTop("reminders", was, mine, now)).toEqual({ ...now, amount: 9, unit: 0 });
    expect(itemOnTop("reminders", was, was, now)).toBe(now);
  });

  it("applySet gives back the same object when there is nothing to do", () => {
    const rule = LISTS.reminders;
    expect(applySet(rule, was, { name: "Old" }, { name: "First" })).toBe(was);
    expect(applySet(rule, was, { name: "First" }, { name: "Second" })).toEqual({ ...was, name: "Second" });
    expect(applySet(rule, was, { name: "Old" }, { name: "Second" })).toBe("changed");
    expect(applySet(rule, was, { amount: 2 }, { amount: 3 })).toBe("invalid");
    expect(applySet(rule, was, { discount: 0 }, { discount: 200 })).toBe("invalid");
  });

  it("a new one's id is made once and is never one of the numbers", () => {
    const made = Array.from({ length: 200 }, tempId);
    expect(new Set(made).size).toBe(200);
    for (const id of made) expect(id).toMatch(/^n[a-z0-9]{8,20}$/);
  });
});
