/* A kind has one way in (POST /api/store/change/<kind>/<id>): the whole-copy save refuses its key, and nothing of the old
   engine still knows it. On a real Postgres too: server/store/change.pg.test.ts. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ONLINE_KEYS } from "@/components/serverSync";
import { LIST_KEYS, VERSION_KEYS } from "@/components/listMerge";
import { INVOICE_KEY } from "@/components/ordersContent";
import { MAINTENANCE_KEY } from "@/components/maintenance";
import { STORE_QR_KEY } from "@/components/storeQr";
import { ONLINE_KEYS as SERVER_ONLINE_KEYS } from "@/server/storeOrders";
import { VERSIONED } from "@/server/store/rules/lists";
import { applyChange, onTop, readChange, type Change } from "./apply";
import { KIND_KEYS, KIND_NAMES, KINDS, ONE, readKind, type Kind } from "./kinds";

/* a save let through its first checks asks the database: no test here has one */
vi.mock("@/server/db", async (real) => ({ ...(await real<object>()), db: async () => { throw new Error("asked the database"); } }));
const { saveStore } = await import("@/server/store/save");

describe.each(KIND_NAMES)("%s", (kind: Kind) => {
  const { key, read, write } = KINDS[kind];

  it("is refused by the whole-copy save, set or removed, alone or beside other keys", async () => {
    const no = { status: 400, body: { result: "invalid" } };
    const text = write(read(null) as never);
    expect(await saveStore({ id: "1" }, { set: { [key]: text } }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { set: { "seen-freedelivery": "{}", [key]: text } }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { remove: [key] }, true)).toEqual(no);
    expect(await saveStore({ id: "1" }, { set: { "seen-freedelivery": "{}" }, remove: [key] }, false)).toEqual(no);
  });

  it("is in none of the old engine's lists", () => {
    const lists: Record<string, Iterable<string>> = { ONLINE_KEYS, SERVER_ONLINE_KEYS, LIST_KEYS, VERSION_KEYS };
    for (const [name, list] of Object.entries(lists)) expect([...list], name).not.toContain(key);
    expect(VERSIONED(key)).toBe(false);
  });

  it("is read back as it was written, and nothing or a broken text gives its defaults", () => {
    const v = read(null);
    expect(readKind(kind, write(v as never))).toEqual(v);
    expect(readKind(kind, null)).toEqual(v);
    expect(readKind(kind, "{broken")).toEqual(v);
  });
});

it("a key that is no kind still goes through that save", async () => {
  await expect(saveStore({ id: "1" }, { set: { "seen-freedelivery": "{}" } }, true)).rejects.toThrow("asked the database");
  expect(new Set(KIND_KEYS).size).toBe(KIND_NAMES.length);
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
  const uses = new RegExp(`\\b(getItem|setItem|removeItem|saveNow|saveNowWhy|accountValue|restoreAccountValue|replaceAccountValue|queueSave|takeServerCopy)\\(\\s*(${names})`);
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
    for (const no of [set("pause", { ready: false }, { ready: true }), set("goal", {}, { amount: 1 }), set("goal", { amount: 1 }, {}), set("goal", { amount: 1, on: 1 }, { amount: 2 }), set("nothing", { a: 1 }, { a: 2 }), set("toString", { a: 1 }, { a: 2 }), set("goal", { amount: 1 }, { amount: 2 }, { id: "other" }), set("goal", { amount: 1 }, { amount: 2 }, { op: "remove" }), set("goal", null, null), readChange(null), readChange([])]) expect(no).toBeNull();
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
