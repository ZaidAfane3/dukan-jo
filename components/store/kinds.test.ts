/* A kind has one way in (POST /api/store/change/<kind>/<id>): the whole-copy save refuses its key, and nothing of the old
   engine still knows it. On a real Postgres too: server/store/change.pg.test.ts. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { demoSeed } from "@/components/demoData";
import { LIST_KEYS, VERSION_KEYS } from "@/components/listMerge";
import { INVOICE_KEY } from "@/components/ordersContent";
import { MAINTENANCE_KEY } from "@/components/maintenance";
import { STORE_QR_KEY } from "@/components/storeQr";
import { VERSIONED } from "@/server/store/rules/lists";
import { applyChange, onTop, readChange, type Change } from "./apply";
import { KIND_KEYS, KIND_NAMES, keyOf, KINDS, LISTS, ONE, readKind, SERVER_KEYS, SOON, type Kind, type ListKind, type ListRule, type Lists, type Row } from "./kinds";
import "@/components/oldEngineKeys";

/* a save let through its first checks asks the database: no test here has one */
vi.mock("@/server/db", async (real) => ({ ...(await real<object>()), db: async () => { throw new Error("asked the database"); } }));
vi.mock("@/server/settings", async (real) => ({ ...(await real<object>()), readSetting: async () => { throw new Error("asked the database"); } }));
const { saveStore } = await import("@/server/store/save");

const LIST_NAMES = Object.keys(LISTS) as ListKind[];
const ALL: Kind[] = [...KIND_NAMES, ...LIST_NAMES];
const textOf = (kind: Kind, v: unknown) => (kind in LISTS ? JSON.stringify(v) : (KINDS[kind as keyof typeof KINDS].write as (v: unknown) => string)(v));

describe.each(ALL.filter((k) => !SOON.includes(k)))("%s", (kind) => {
  const key = keyOf(kind);

  it("is refused by the whole-copy save, set or removed, alone or beside other keys", async () => {
    const no = { status: 400, body: { result: "invalid" } };
    const text = textOf(kind, readKind(kind, null));
    expect(await saveStore({ id: "1" }, { set: { [key]: text } }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { set: { "seen-example": "{}", [key]: text } }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { remove: [key] }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { set: { "seen-example": "{}" }, remove: [key] }, false)).toEqual(no);
  });

  it("is in none of the old engine's lists", () => {
    const lists: Record<string, Iterable<string>> = { LIST_KEYS, VERSION_KEYS };
    for (const [name, list] of Object.entries(lists)) expect([...list], name).not.toContain(key);
    expect(VERSIONED(key)).toBe(false);
  });

  it("is read back as it was written, and nothing or a broken text gives its defaults", () => {
    const v = readKind(kind, null);
    expect(readKind(kind, textOf(kind, v))).toEqual(v);
    expect(readKind(kind, "{broken")).toEqual(v);
  });
});

it("the server's own numbers are refused by the whole-copy save too", async () => {
  for (const key of SERVER_KEYS) for (const body of [{ set: { [key]: "9" } }, { remove: [key] }]) expect(await saveStore({ id: "1" }, body, true)).toEqual({ status: 400, body: { result: "invalid" } });
  expect(SERVER_KEYS).toContain("seen-product-last-id");
});

it("a key that is no kind still goes through that save", async () => {
  await expect(saveStore({ id: "1" }, { set: { "seen-example": "{}" } }, true)).rejects.toThrow("asked the database");
  expect(new Set(ALL.map(keyOf)).size).toBe(ALL.length);
});

it("a kind still saved the old way goes through that save too", async () => {
  expect(KIND_KEYS).toEqual(ALL.filter((k) => !SOON.includes(k)).map(keyOf));
  for (const kind of SOON) await expect(saveStore({ id: "1" }, { set: { [keyOf(kind)]: "[]" } }, true), kind).rejects.toThrow("asked the database");
});

describe("read twice gives the same", () => {
  /* what a field may hold that is not one for it, or not as it is kept */
  const ODD: unknown[] = [null, true, false, 0, -1, 3.7, 1e12, "", "abc", "  a \u00a0 b ", "12", "x".repeat(5000), "ض ".repeat(3000), [], ["a", "a", null, 5], [{}], {}, { id: 1 }, "data:image/png;base64,AAAA", "/media/1", "#ABCDEF"];
  const seeds = [demoSeed("ar").local, demoSeed("en").local];
  /* the tour has no import going on and no report he made, and its categories are the ones its products name */
  const POST = { id: "17900000000000001", urls: ["https://scontent.cdninstagram.com/a.jpg", "https://scontent.cdninstagram.com/b.jpg"], order: [1, 0], type: "CAROUSEL_ALBUM", name: "Oud", price: "12.50", sale: "", quantity: "5", unlimited: false, description: "Two\nlines", categories: ["Oud"], edited: true };
  const CATEGORIES = [{ id: "n:oud", ar: "عود", en: "Oud", made: true }, { id: "naaaaaaaaa", ar: "", en: "Musk", main: "n:oud" }];
  const REPORTS = [{ id: 1, name: "Month", section: 7, range: 2, format: 0, columns: ["number", "total"] }, { id: 2, name: "November", section: 0, range: 3, format: 1, period: { kind: "month", year: 2026, month: 11 } }];
  const MORE: Partial<Record<Kind, unknown[]>> = { igDraft: [[POST]], categories: [CATEGORIES], reports: [REPORTS] };
  const saved = (kind: Kind) => MORE[kind] ?? seeds.flatMap((s) => (s[keyOf(kind)] ? [JSON.parse(s[keyOf(kind)]) as unknown] : []));

  it.each(KIND_NAMES)("%s", (kind) => {
    const { read, write } = KINDS[kind] as { read: (v: unknown) => unknown; write: (v: unknown) => string };
    const none = read(null) as Row;
    const all = [...saved(kind), ...ODD, ...Object.keys(none).flatMap((f) => ODD.map((v) => ({ ...none, [f]: v })))];
    for (const x of all) {
      const once = read(x);
      expect(read(once), JSON.stringify(x).slice(0, 200)).toEqual(once);
      expect(read(JSON.parse(write(once))), JSON.stringify(x).slice(0, 200)).toEqual(once);
    }
  });

  it.each(LIST_NAMES)("%s", (kind) => {
    const { clean, tidy, groups } = LISTS[kind] as ListRule<Lists[ListKind]>;
    const rows = saved(kind).flat() as Row[];
    expect(rows.length, "one to read").toBeGreaterThan(0);
    const fields = new Set([...rows.flatMap((r) => Object.keys(r)), ...groups.flat()]);
    for (const x of [...rows, {}, ...rows.slice(0, 5).flatMap((r) => [...fields].flatMap((f) => ODD.map((v) => ({ ...r, [f]: v }))))]) {
      const once = clean(x);
      if (once) expect(clean({ ...once }), JSON.stringify(x).slice(0, 200)).toEqual(once);
      if (once) expect(clean(JSON.parse(JSON.stringify(once))), JSON.stringify(x).slice(0, 200)).toEqual(once);
    }
    const list = readKind(kind, JSON.stringify(rows));
    expect(list.length).toBeGreaterThan(0);
    if (tidy) expect(tidy(list)).toEqual(list);
  });
});

it("no page keeps a kind in the browser itself", () => {
  const root = path.resolve(__dirname, "../..");
  /* backend.ts writes them for a guest and the tour, through KINDS[k].key */
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "app", "components"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== "components/store/backend.ts");
  expect(files.length).toBeGreaterThan(300);
  const consts: Record<string, string> = { MAINTENANCE_KEY, INVOICE_KEY, STORE_QR_KEY };
  const names = [...KIND_KEYS.map((k) => `["'\`]${k}["'\`]`), ...Object.keys(consts).filter((c) => KIND_KEYS.includes(consts[c]))].join("|");
  /* localStorage or the engine's own calls, with one of the names as the first thing given */
  const uses = new RegExp(`\\b(getItem|setItem|removeItem|accountValue|restoreAccountValue|replaceAccountValue|queueSave|takeServerCopy)\\(\\s*(${names})`);
  expect(uses.test('localStorage.setItem("seen-goal", x)') && uses.test("loadX(localStorage.getItem(INVOICE_KEY))")).toBe(true);
  const found = files.filter((f) => {
    try {
      return uses.test(readFileSync(path.join(root, f), "utf8"));
    } catch {
      /* deleted, not committed yet */
      return false;
    }
  });
  expect(found, "read it with useKind() and change it with change() (components/store/memory.ts)").toEqual([]);
});

describe("one change (apply.ts)", () => {
  const set = (kind: string, was: unknown, to: unknown, o: object = {}) => readChange({ op: "set", kind, id: ONE, was, set: to, ...o });

  it("is only a field a page may set, with what he saw in it", () => {
    expect(set("pause", { on: true }, { on: false })).toEqual({ op: "set", kind: "pause", id: ONE, was: { on: true }, set: { on: false } });
    for (const no of [set("pause", { ready: false }, { ready: true }), set("goal", {}, { amount: 1 }), set("goal", { amount: 1 }, {}), set("goal", { amount: 1, on: 1 }, { amount: 2 }), set("nothing", { a: 1 }, { a: 2 }), set("toString", { a: 1 }, { a: 2 }), set("goal", { amount: 1 }, { amount: 2 }, { id: "other" }), set("goal", { amount: 1 }, { amount: 2 }, { op: "remove" }), set("goal", { amount: 1 }, { amount: 2 }, { more: 1 }), set("reminders", { name: "a" }, { name: "b" }), set("goal", null, null), readChange(null), readChange([])]) expect(no).toBeNull();
  });

  it("is done on what he saw, left when it is there already, and refused when somebody else changed it", () => {
    const c = readChange({ op: "set", kind: "qr", id: ONE, was: { color: "ink" }, set: { color: "brand" } }) as Change;
    expect(applyChange({ logo: true, color: "ink" }, c)).toEqual({ logo: true, color: "brand" });
    const there = { logo: true, color: "brand" as const };
    expect(applyChange(there, c)).toBe(there);
    const g = readChange({ op: "set", kind: "goal", id: ONE, was: { amount: 1 }, set: { amount: 2 } }) as Change;
    expect(applyChange({ amount: 3 }, g)).toBe("changed");
  });

  it("is no change when a value is not one for its field: what is saved would be lost", () => {
    for (const bad of ["abc", -5, 1e12, [], {}, true]) expect(set("goal", { amount: 1 }, { amount: bad }), JSON.stringify(bad)).toBeNull();
    for (const bad of ["red", 3, {}]) expect(set("qr", { color: "brand" }, { color: bad }), JSON.stringify(bad)).toBeNull();
    expect(set("invoice", { watermarkImage: "" }, { watermarkImage: "https://elsewhere.test/a.png" })).toBeNull();
    /* emptied on purpose, or put back as it starts */
    for (const [kind, f, v] of [["goal", "amount", 0], ["goal", "amount", ""], ["goal", "amount", null], ["qr", "color", "ink"], ["qr", "logo", false], ["invoice", "watermarkImage", ""], ["invoice", "customTitle", ""]] as const) expect(set(kind, { [f]: 1 }, { [f]: v }), `${f} ${v}`).not.toBeNull();
  });

  it.each(KIND_NAMES)("%s: every value a page has can be sent", (kind) => {
    const v = KINDS[kind].read(null) as Record<string, unknown>;
    for (const f of KINDS[kind].fields as readonly string[]) expect(set(kind, { [f]: v[f] }, { [f]: v[f] }), f).not.toBeNull();
  });

  it("met a newer value: what he typed stays, on what is there now", () => {
    const was = readKind("invoice", null);
    const mine = { ...was, customTitle: "Mine" };
    const now = { ...was, customTitle: "Theirs", thanksText: "Theirs", stampOpacity: 80 };
    expect(onTop("invoice", was, mine, now)).toEqual({ ...now, customTitle: "Mine" });
    expect(onTop("invoice", was, was, now)).toEqual(now);
  });

  it("opening the store drops the mark of a store never opened yet", () => {
    const c = readChange({ op: "set", kind: "pause", id: ONE, was: { on: true }, set: { on: false } }) as Change;
    expect(applyChange({ on: true, ready: true }, c)).toEqual({ on: false, ready: false });
  });
});
