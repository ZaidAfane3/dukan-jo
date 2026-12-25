/* His unsent work: kept at once, offered and never sent, one account's own, gone once saved or refused. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ email: "a@x.jo" as string | null, tour: false }));
vi.mock("../demoSandbox", () => ({ signedInAs: () => who.email, demoActive: () => who.tour }));
import { dropOnceKept, dropUnsent, hasUnsent, keepUnsent, UNSENT, unsentLeft, unsentWork } from "./unsent";

let kept: Map<string, string>;
let full: boolean;
const sent = vi.fn();
beforeEach(() => {
  kept = new Map();
  full = false;
  Object.assign(who, { email: "a@x.jo", tour: false });
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return kept.size;
      },
      key: (i: number) => [...kept.keys()][i] ?? null,
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error("full");
        kept.set(k, v);
      },
      removeItem: (k: string) => void kept.delete(k),
    },
  });
  vi.stubGlobal("fetch", sent);
});
afterEach(() => {
  /* nothing here ever sends */
  expect(sent).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
const WORK = { config: { theme: { primary: "#112233" } } };

describe("kept", () => {
  it("at once, by what it is of, and offered as often as he comes back", () => {
    expect(keepUnsent("design", "v1", WORK)).toBe(true);
    expect(keepUnsent("product:5", "v9", { name: "Oud" })).toBe(true);
    expect([...kept.keys()]).toEqual([`${UNSENT}a@x.jo`]);
    expect([unsentWork("design"), unsentWork("design"), unsentWork("product:5"), unsentWork("product:6")]).toEqual([{ v: "v1", value: WORK }, { v: "v1", value: WORK }, { v: "v9", value: { name: "Oud" } }, null]);
    keepUnsent("design", "v2", { config: {} });
    expect(unsentWork("design")).toEqual({ v: "v2", value: { config: {} } });
  });

  it("no room: said, and what was kept before stays", () => {
    keepUnsent("design", "v1", WORK);
    full = true;
    expect(keepUnsent("design", "v2", {})).toBe(false);
    expect(unsentWork("design")).toEqual({ v: "v1", value: WORK });
  });

  it("a guest and the tour keep none", () => {
    who.email = null;
    expect([keepUnsent("design", "v1", WORK), hasUnsent()]).toEqual([false, false]);
    Object.assign(who, { email: "a@x.jo", tour: true });
    expect([keepUnsent("design", "v1", WORK), unsentWork("design")]).toEqual([false, null]);
    expect(kept.size).toBe(0);
  });

  it("broken, blocked, or with parts that are none: nothing is offered", () => {
    for (const text of ["{", "null", "[]", '"x"', '{"design":5}', '{"design":{"v":1,"value":{}}}', '{"design":{"v":"1"}}']) {
      kept.set(`${UNSENT}a@x.jo`, text);
      expect([unsentWork("design"), hasUnsent()], text).toEqual([null, false]);
    }
    expect(unsentWork("constructor")).toBeNull();
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
    expect([keepUnsent("design", "v1", WORK), unsentWork("design")]).toEqual([false, null]);
  });
});

it("another account in this browser never sees it, nor takes it away", () => {
  keepUnsent("design", "v1", WORK);
  who.email = "b@x.jo";
  expect([unsentWork("design"), hasUnsent()]).toEqual([null, false]);
  dropUnsent("design");
  keepUnsent("design", "v7", {});
  who.email = "a@x.jo";
  expect(unsentWork("design")).toEqual({ v: "v1", value: WORK });
});

describe("gone", () => {
  it("when he saves or says no, the others stay; the last one takes the key with it", () => {
    keepUnsent("design", "v1", WORK);
    keepUnsent("product:5", "v9", {});
    dropUnsent("design");
    expect([unsentWork("design"), hasUnsent()]).toEqual([null, true]);
    dropUnsent("product:5");
    expect([hasUnsent(), kept.size]).toEqual([false, 0]);
  });

  it("unseen, when it is what is saved already; work on an older one is still offered", () => {
    keepUnsent("design", "v1", WORK);
    expect(unsentWork("design", [null, { config: {} }])).toEqual({ v: "v1", value: WORK });
    expect(unsentWork("design", [null, JSON.parse(JSON.stringify(WORK))])).toBeNull();
    expect(kept.size).toBe(0);
  });

  it("once his work is kept on the server, but not what he made while it was on its way", () => {
    keepUnsent("design", "v1", WORK);
    dropOnceKept("design")();
    expect(unsentWork("design")).toBeNull();
    keepUnsent("design", "v1", WORK);
    const done = dropOnceKept("design");
    keepUnsent("design", "v1", { config: { newer: true } });
    done();
    expect(unsentWork("design")).toEqual({ v: "v1", value: { config: { newer: true } } });
    /* nothing was here when it went */
    dropUnsent("design");
    const none = dropOnceKept("design");
    keepUnsent("design", "v2", WORK);
    none();
    expect(unsentWork("design")).toEqual({ v: "v2", value: WORK });
  });
});

it("a Save kept with nothing made since: also what an older send left here meanwhile goes", () => {
  const done = dropOnceKept("design");
  keepUnsent("design", "v1", WORK);
  done(true);
  expect(unsentWork("design")).toBeNull();
});

it("signed out: whether anything of his is still here, for the page that says so", () => {
  who.email = null;
  expect(unsentLeft()).toBe(false);
  who.email = "a@x.jo";
  keepUnsent("design", "v1", null);
  who.email = null;
  expect(unsentLeft()).toBe(false);
  who.email = "a@x.jo";
  keepUnsent("design", "v1", WORK);
  who.email = null;
  expect([unsentLeft(), hasUnsent()]).toEqual([true, false]);
});

it("work he threw away before the server heard of it: remembered, and nothing to ask about as he logs out", () => {
  keepUnsent("design", "v1", null);
  expect([unsentWork("design"), hasUnsent()]).toEqual([{ v: "v1", value: null }, false]);
  dropOnceKept("design")();
  expect(unsentWork("design")).toBeNull();
});
