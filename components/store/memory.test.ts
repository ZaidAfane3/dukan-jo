/* What the pages have of the store's values (memory.ts), against a small stand-in for Bastah's server that does a change
   as the real one does (apply.ts) and answers a repeated request with its first answer (server/onceKey.ts). This project
   tests without a page, so React's two hooks here have a stand-in too. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Change } from "./apply";
import type { OneKind as Kind, One as Kinds } from "./kinds";

const react = vi.hoisted(() => ({ opening: false, stops: [] as (() => void)[], drawn: 0 }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useSyncExternalStore: (listen: (f: () => void) => () => void, get: () => unknown) => {
    if (react.opening) react.stops.push(listen(() => void react.drawn++));
    return get();
  },
  useEffect: (f: () => void) => void (react.opening && f()),
}));
const media = vi.hoisted(() => ({ forgotten: [] as string[][], sent: [] as string[][], answer: null as unknown }));
vi.mock("../media", () => ({
  forgetSent: async (ids: string[]) => void media.forgotten.push(ids),
  sendNewPicture: async (url: string, kind: string) => (media.sent.push([url, kind]), media.answer),
}));

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
class FakeChannel {
  static open: FakeChannel[] = [];
  static posted: unknown[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor(public name: string) {
    FakeChannel.open.push(this);
  }
  postMessage(data: unknown) {
    FakeChannel.posted.push(data);
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/dashboard") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc, BroadcastChannel: FakeChannel });

const { applyChange } = await import("./apply");
const { KIND_KEYS, KIND_NAMES, readKind } = await import("./kinds");
const { REQUEST_KEY } = await import("../sendChange");

/* ---------------- the server ---------------- */
let server: { rev: number; values: Kinds; answers: Map<string, string> };
type Call = { method: string; path: string; body: string; key: string | null; change?: Change };
let calls: Call[] = [];
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
/** Changed by somebody else: another device, an order, Diwan */
const elsewhere = <K extends Kind>(k: K, v: Partial<Kinds[K]>) => {
  server.values = { ...server.values, [k]: { ...server.values[k], ...v } };
  server.rev++;
};
function serve(c: Call): Response {
  if (c.method === "GET") return json(200, { result: "ok", rev: server.rev, values: server.values });
  const again = server.answers.get(`${c.key} ${c.body}`);
  if (again) return new Response(again, { status: 200 });
  const change = c.change as Change;
  const { kind } = change;
  const next = applyChange(server.values[kind], change);
  if (next === "changed") return json(409, { result: "changed", kind, rev: server.rev, values: { [kind]: server.values[kind] } });
  if (next !== server.values[kind]) elsewhere(kind, next);
  const said = { result: "ok", rev: server.rev, values: { [kind]: next } };
  server.answers.set(`${c.key} ${c.body}`, JSON.stringify(said));
  return json(200, said);
}
/* what happens to the next requests, in their order (then: served) */
let next: ((c: Call) => Response | Promise<Response>)[] = [];
const noAnswer = () => {
  throw new Error("offline");
};
const lost = (c: Call) => (serve(c), noAnswer());
/** Answered (as the server was when asked, or when let go: `late`) only once it is let go */
function held(o: { late?: boolean } = {}) {
  let go = () => {};
  const wait = new Promise<void>((r) => (go = r));
  next.push(async (c) => {
    if (o.late) return wait.then(() => serve(c));
    const r = serve(c);
    return wait.then(() => r);
  });
  return () => go();
}
vi.stubGlobal("fetch", async (url: string, o: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
  if (!url.startsWith("/api/store/")) return json(200, {});
  const c: Call = { method: o.method ?? "GET", path: url, body: o.body ?? "", key: o.headers?.[REQUEST_KEY] ?? null };
  if (o.body) c.change = (JSON.parse(o.body) as { do: Change[] }).do[0];
  calls.push(c);
  return (next.shift() ?? serve)(c);
});

const { installAccounts, signInAs } = await import("../demoSandbox");
const { DESIGN_KEPT, dropSaves, SAVE_REFUSED, waitingKeys, whenSignedOut } = await import("../serverSync");
const { change, closedByFirstDesign, kindNow, onItsWay, reload, undone, useKind } = await import("./memory");
installAccounts();
const signedOut = vi.fn();
whenSignedOut(signedOut);

const first = (draw: () => unknown) => {
  react.opening = true;
  draw();
  react.opening = false;
};
/** A page showing one of the values: what it gives draws it again */
function open<K extends Kind>(kind: K) {
  first(() => useKind(kind));
  return () => useKind(kind);
}
const settle = () => new Promise((r) => setTimeout(r, 2));
const reads = () => calls.filter((c) => c.method === "GET").length;
const sent = () => calls.filter((c) => c.method === "POST").map((c) => c.change);
const goal = (amount: number) => ({ amount });

let n = 0;
beforeEach(() => {
  server = { rev: 1, values: { goal: goal(100), qr: { logo: false, color: "ink" }, invoice: readKind("invoice", null), pause: { on: false, ready: false } }, answers: new Map() };
  signInAs(`m${++n}@x.com`);
  calls = [];
  next = [];
  FakeChannel.posted = [];
  media.forgotten = [];
  media.sent = [];
  media.answer = null;
  signedOut.mockClear();
});
afterEach(() => {
  react.stops.splice(0).forEach((f) => f());
  vi.useRealTimers();
  doc.visibilityState = "visible";
});

describe("reading", () => {
  it("is loading, then ready with what the server has, asked for once by however many pages", async () => {
    const g = open("goal");
    const p = open("pause");
    expect(g()).toEqual({ state: "loading", value: goal(0), going: null });
    expect(kindNow("goal")).toBeNull();
    await settle();
    expect(g()).toEqual({ state: "ready", value: goal(100), going: null });
    expect(p().state).toBe("ready");
    expect(kindNow("goal")).toEqual(goal(100));
    open("qr");
    await settle();
    expect(calls.map((c) => c.path)).toEqual([`/api/store/kinds?of=${KIND_NAMES.join(",")}`]);
  });

  it.each([
    ["no connection", noAnswer],
    ["the server's own error", () => json(500, {})],
    ["an answer that is not one", () => json(200, { result: "ok" })],
  ])("%s: failed, and reload reads it", async (_, no) => {
    next = [no];
    const g = open("goal");
    await settle();
    expect(g().state).toBe("failed");
    expect(kindNow("goal")).toBeNull();
    await reload();
    expect(g()).toMatchObject({ state: "ready", value: goal(100) });
  });

  it("failed: the next page that shows it asks again", async () => {
    next = [noAnswer];
    open("goal");
    await settle();
    const g = open("goal");
    await settle();
    expect(g()).toMatchObject({ state: "ready", value: goal(100) });
  });

  it("failed: asked again by itself while a page waits for it, less and less often, and no more once it is read", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    next = [noAnswer, noAnswer, noAnswer];
    const g = open("goal");
    const at = async (ms: number) => (await vi.advanceTimersByTimeAsync(ms), reads());
    expect(await at(4_900)).toBe(1);
    expect(await at(200)).toBe(2);
    expect(g().state).toBe("failed");
    expect(await at(9_500)).toBe(2);
    expect(await at(1_000)).toBe(3);
    expect(await at(21_000)).toBe(4);
    expect(g()).toMatchObject({ state: "ready", value: goal(100) });
    expect(await at(600_000)).toBe(4);
  });

  it("failed, and the page closed: not asked for", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    next = [noAnswer];
    open("goal");
    await vi.advanceTimersByTimeAsync(10);
    react.stops.splice(0).forEach((f) => f());
    await vi.advanceTimersByTimeAsync(600_000);
    expect(reads()).toBe(1);
  });

  it("a value already shown stays while it asks again, and when that fails", async () => {
    const g = open("goal");
    await settle();
    next = [noAnswer];
    const again = reload();
    expect(g()).toMatchObject({ state: "ready", value: goal(100) });
    await again;
    expect(g()).toMatchObject({ state: "ready", value: goal(100) });
  });

  it("a session that ended is said once to the accounts, and shows nothing as his", async () => {
    next = [() => json(401, { result: "signed-out" })];
    const g = open("goal");
    await settle();
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(g().state).toBe("failed");
  });

  it("asks again when the connection is back, and on coming back to the tab after a while", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000 });
    next = [noAnswer];
    const g = open("goal");
    await settle();
    win.dispatchEvent(new Event("online"));
    await settle();
    expect(g().value).toEqual(goal(100));

    elsewhere("goal", goal(300));
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(reads()).toBe(2);
    vi.setSystemTime(1_031_000);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(reads()).toBe(2);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(reads()).toBe(3);
    expect(g().value).toEqual(goal(300));
  });

  it("with no page showing any of it, neither asks", async () => {
    await reload();
    calls = [];
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3_600_000 });
    win.dispatchEvent(new Event("online"));
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(calls).toEqual([]);
  });

  it("the first design kept closes the store: shown at once, then asked for, also when a read was on its way", async () => {
    const p = open("pause");
    await settle();
    closedByFirstDesign();
    expect(p().value).toEqual({ on: true, ready: true });
    const letGo = held();
    void reload();
    elsewhere("pause", { on: true, ready: true });
    win.dispatchEvent(new Event(DESIGN_KEPT));
    letGo();
    await settle();
    expect(reads()).toBe(3);
    expect(p().value).toEqual({ on: true, ready: true });
  });
});

/* the design is still on its way (or waits for the connection): the server says the store is open, as it was */
it("the first design closes the store also for a read answered before the server has that design", async () => {
  const p = open("pause");
  await settle();
  win.localStorage.setItem("seen-storefront", "{}");
  expect(waitingKeys().has("seen-storefront")).toBe(true);
  closedByFirstDesign();
  elsewhere("goal", goal(300));
  await reload();
  expect(kindNow("goal")).toEqual(goal(300));
  expect(p().value).toEqual({ on: true, ready: true });
  /* no longer waiting: what the server says is what it is */
  dropSaves();
  await reload();
  expect(p().value).toEqual({ on: false, ready: false });
});

describe("a change", () => {
  it("sends only the fields that differ, as he saw them and as he wants them", async () => {
    const q = open("qr");
    await settle();
    expect(await change("qr", q().value, { ...q().value, color: "brand" })).toEqual({ result: "ok" });
    expect(sent()).toEqual([{ op: "set", kind: "qr", id: "main", was: { color: "ink" }, set: { color: "brand" } }]);
    expect(calls[1].path).toBe("/api/store/change/qr/main");
    expect(calls[1].key).toBeTruthy();
    expect(q()).toEqual({ state: "ready", value: { logo: false, color: "brand" }, going: null });
  });

  it("of nothing sends nothing", async () => {
    await reload();
    expect(await change("goal", goal(100), goal(100))).toEqual({ result: "ok" });
    expect(sent()).toEqual([]);
  });

  it("shows on its way at once, beside the server's value, and draws the page again", async () => {
    const g = open("goal");
    await settle();
    react.drawn = 0;
    const letGo = held({ late: true });
    const job = change("goal", goal(100), goal(200));
    expect(g()).toEqual({ state: "ready", value: goal(100), going: goal(200) });
    expect(react.drawn).toBe(1);
    letGo();
    await job;
    expect(g()).toEqual({ state: "ready", value: goal(200), going: null });
    expect(react.drawn).toBe(2);
  });

  it("refused: what it showed is taken off, and why is said", async () => {
    server.values.pause = { on: true, ready: true };
    const p = open("pause");
    await settle();
    next = [() => json(409, { result: "not-ready", missing: ["pay", "setup"], why: { steps: ["pay"] } })];
    const job = change("pause", p().value, { ...p().value, on: false });
    expect(p().going).toEqual({ on: false });
    expect(await job).toMatchObject({ result: "refused", missing: ["pay", "setup"] });
    expect(p()).toEqual({ state: "ready", value: { on: true, ready: true }, going: null });
    /* a need this page has no words for: refused, without a list that would leave it out */
    next = [() => json(409, { result: "not-ready", missing: ["pay", "something new"] })];
    const r = await change("pause", p().value, { ...p().value, on: false });
    expect(r.result).toBe("refused");
    expect(r).not.toHaveProperty("missing");
  });

  it("refused as signed out: said to the accounts", async () => {
    await reload();
    next = [() => json(401, { result: "signed-out" })];
    expect(await change("goal", goal(100), goal(5))).toEqual({ result: "refused" });
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(kindNow("goal")).toEqual(goal(100));
  });

  it("two of a kind go one after the other, and what both set shows meanwhile", async () => {
    const q = open("qr");
    await settle();
    const first = held({ late: true });
    const second = held({ late: true });
    const a = change("qr", { logo: false, color: "ink" }, { logo: true, color: "ink" });
    const b = change("qr", { logo: true, color: "ink" }, { logo: false, color: "brand" });
    await settle();
    expect(sent()).toHaveLength(1);
    expect(q().going).toEqual({ logo: false, color: "brand" });
    first();
    expect(await a).toEqual({ result: "ok" });
    await settle();
    expect(sent()).toHaveLength(2);
    expect(q()).toMatchObject({ value: { logo: true, color: "ink" }, going: { logo: false, color: "brand" } });
    second();
    expect(await b).toEqual({ result: "ok" });
    expect(q()).toMatchObject({ value: { logo: false, color: "brand" }, going: null });
  });

  it("the first of two refused: only its own part is taken off, and the second still goes", async () => {
    const q = open("qr");
    await settle();
    next = [() => json(409, { result: "off" })];
    const second = held({ late: true });
    const a = change("qr", { logo: false, color: "ink" }, { logo: true, color: "ink" });
    const b = change("qr", { logo: true, color: "ink" }, { logo: true, color: "brand" });
    expect(await a).toEqual({ result: "refused" });
    expect(q().going).toEqual({ color: "brand" });
    second();
    expect(await b).toEqual({ result: "ok" });
    expect(server.values.qr).toEqual({ logo: false, color: "brand" });
  });

  it("two kinds do not wait for each other", async () => {
    await reload();
    const letGo = held({ late: true });
    const a = change("goal", goal(100), goal(7));
    expect(await change("qr", server.values.qr, { ...server.values.qr, logo: true })).toEqual({ result: "ok" });
    letGo();
    expect(await a).toEqual({ result: "ok" });
  });

  it("changed elsewhere since he saw it: not kept, and the page has the newer value; another field is no conflict", async () => {
    const g = open("goal");
    const q = open("qr");
    await settle();
    elsewhere("goal", goal(300));
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "changed" });
    expect(server.values.goal).toEqual(goal(300));
    expect(g()).toEqual({ state: "ready", value: goal(300), going: null });
    /* tried again on what is there now */
    expect(await change("goal", g().value, goal(200))).toEqual({ result: "ok" });
    elsewhere("qr", { logo: true });
    expect(await change("qr", q().value, { ...q().value, color: "brand" })).toEqual({ result: "ok" });
    expect(q().value).toEqual({ logo: true, color: "brand" });
  });

  it("an Undo says kept, changed since, no connection or refused", () => {
    expect((["ok", "changed", "refused", "offline"] as const).map((result) => undone({ result }))).toEqual([true, false, "refused", "offline"]);
  });

  it("no connection: asked once what the server has, not kept, and not sent later by itself", async () => {
    const g = open("goal");
    await settle();
    calls = [];
    next = [noAnswer, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    expect(calls.map((c) => c.method)).toEqual(["POST", "GET"]);
    expect(g()).toEqual({ state: "ready", value: goal(100), going: null });
    win.dispatchEvent(new Event("online"));
    await settle();
    expect(sent()).toHaveLength(1);
    expect(server.values.goal).toEqual(goal(100));
  });

  it("busy, and the server has the old value: not kept, and pressed again it is the same request", async () => {
    await reload();
    calls = [];
    next = [() => json(503, { result: "busy" })];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "ok" });
    const [a, b] = calls.filter((c) => c.method === "POST");
    expect([b.key, b.body]).toEqual([a.key, a.body]);
  });

  it("kept, but its answer was lost: asked once, and it is kept", async () => {
    const g = open("goal");
    await settle();
    calls = [];
    next = [lost];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "ok" });
    expect(calls.map((c) => c.method)).toEqual(["POST", "GET"]);
    expect(g()).toEqual({ state: "ready", value: goal(200), going: null });
  });

  it("on its way: a page opened again meanwhile can wait for its answer", async () => {
    await reload();
    expect(onItsWay("pause")).toBeNull();
    const letGo = held({ late: true });
    next.push(() => json(409, { result: "off" }));
    const job = change("pause", { on: false, ready: false }, { on: true, ready: false });
    const again = change("pause", { on: true, ready: false }, { on: false, ready: false });
    expect(onItsWay("goal")).toBeNull();
    const heard = onItsWay("pause");
    letGo();
    expect(await job).toEqual({ result: "ok" });
    expect(await heard).toEqual(await again);
    expect(await heard).toEqual({ result: "refused" });
    expect(onItsWay("pause")).toBeNull();
  });

  describe("with a picture still in it", () => {
    const data = "data:image/png;base64,AAAA";
    const url = `/media/${"a".repeat(24)}`;
    const stamp = async () => {
      await reload();
      const inv = kindNow("invoice") as Kinds["invoice"];
      return change("invoice", inv, { ...inv, stampImage: data, customTitle: "A" });
    };

    it("the picture goes first, and the change carries its address", async () => {
      media.answer = { url };
      expect(await stamp()).toEqual({ result: "ok" });
      expect(media.sent).toEqual([[data, "logo"]]);
      expect(sent()).toMatchObject([{ set: { stampImage: url, customTitle: "A" } }]);
      expect(kindNow("invoice")).toMatchObject({ stampImage: url, customTitle: "A" });
    });

    it.each([
      ["offline", { result: "offline" }],
      ["full", { result: "refused", picture: "full" }],
      ["type", { result: "refused", picture: "type" }],
    ])("it can't go (%s): nothing is sent, and why is said", async (problem, says) => {
      media.answer = { problem };
      expect(await stamp()).toEqual(says);
      expect(sent()).toEqual([]);
    });
  });

  it("a picture it names is gone from the server: kept, said, and the same file chosen again is sent", async () => {
    await reload();
    const said: string[] = [];
    const hear = (e: Event) => said.push((e as CustomEvent<string>).detail);
    win.addEventListener(SAVE_REFUSED, hear);
    next = [(c) => {
      const kept = serve(c);
      return kept.json().then((b) => json(200, { ...b, gone: ["pic1", 7] }));
    }];
    const inv = kindNow("invoice") as Kinds["invoice"];
    expect(await change("invoice", inv, { ...inv, watermarkImage: "/media/1/pic1.webp" })).toEqual({ result: "ok", gone: ["pic1"] });
    await settle();
    win.removeEventListener(SAVE_REFUSED, hear);
    expect(said).toEqual(["picture-gone"]);
    expect(media.forgotten).toEqual([["pic1"]]);
  });
});

describe("answers out of their order", () => {
  it("a read asked before a change and answered after it does not put the old value back", async () => {
    const g = open("goal");
    await settle();
    const letGo = held();
    const read = reload();
    await change("goal", goal(100), goal(200));
    expect(g().value).toEqual(goal(200));
    letGo();
    await read;
    expect(g().value).toEqual(goal(200));
  });

  it("a change's answer older than what was read since does not either", async () => {
    const g = open("goal");
    await settle();
    const letGo = held();
    const job = change("goal", goal(100), goal(200));
    await settle();
    elsewhere("goal", goal(300));
    await reload();
    expect(g().value).toEqual(goal(300));
    letGo();
    expect(await job).toEqual({ result: "ok" });
    expect(g()).toEqual({ state: "ready", value: goal(300), going: null });
  });
});

describe("another account", () => {
  it("empties what is kept and asks for its own; the late answers of the one before are dropped", async () => {
    const g = open("goal");
    await settle();
    const read = held();
    void reload();
    const kept = held();
    const a = change("goal", goal(100), goal(200));
    const queued = change("goal", goal(200), goal(250));
    await settle();
    expect(sent()).toHaveLength(1);

    const B = { rev: 1, values: { ...server.values, goal: goal(5) }, answers: new Map<string, string>() };
    server = B;
    calls = [];
    signInAs(`b${n}@x.com`);
    expect(g()).toEqual({ state: "loading", value: goal(0), going: null });
    await settle();
    expect(g()).toEqual({ state: "ready", value: goal(5), going: null });
    /* the next merchant's own change does not wait for them, nor shows what they set */
    expect(await change("goal", goal(5), goal(6))).toEqual({ result: "ok" });
    expect(g()).toEqual({ state: "ready", value: goal(6), going: null });
    read();
    kept();
    expect(await a).toEqual({ result: "refused" });
    /* the one still waiting its turn is never sent as the next merchant's */
    expect(await queued).toEqual({ result: "refused" });
    await settle();
    expect(g()).toEqual({ state: "ready", value: goal(6), going: null });
    expect(sent()).toHaveLength(1);
    expect(B.values.goal).toEqual(goal(6));
  });

  it("signed out: nothing of his stays", async () => {
    const g = open("goal");
    await settle();
    signInAs(null);
    calls = [];
    await settle();
    expect(g().value).toEqual(goal(0));
    expect(calls).toEqual([]);
  });
});

describe("the other tabs of this browser", () => {
  it("are told the kind's name of a change that was kept, nothing else", async () => {
    await reload();
    await change("goal", goal(100), goal(4321));
    next = [() => json(409, { result: "off" })];
    await change("qr", server.values.qr, { ...server.values.qr, logo: true });
    next = [noAnswer, noAnswer];
    await change("qr", server.values.qr, { ...server.values.qr, logo: true });
    expect(FakeChannel.open.map((c) => c.name)).toEqual(["bastah-store"]);
    expect(FakeChannel.posted).toEqual([["goal"]]);
  });

  it("told by another tab: asks the server, again when a read was already on its way", async () => {
    const g = open("goal");
    await settle();
    const letGo = held();
    void reload();
    elsewhere("goal", goal(900));
    FakeChannel.open[0].onmessage?.({ data: ["goal"] });
    letGo();
    await settle();
    expect(reads()).toBe(3);
    expect(g().value).toEqual(goal(900));
    expect(FakeChannel.posted).toEqual([]);
  });
});

it("nothing of a merchant's values is kept in this browser", async () => {
  await reload();
  await change("goal", goal(100), goal(4321));
  next = [noAnswer, noAnswer];
  await change("qr", server.values.qr, { ...server.values.qr, color: "brand" });
  const all = [...local.kept, ...win.sessionStorage.kept].map(([k, v]) => `${k}=${v}`);
  expect(all.filter((x) => KIND_KEYS.some((k) => x.includes(k)) || /4321|"brand"/.test(x))).toEqual([]);
});

/* Set to 200 with its answer lost, put back to 100 on another device, then set to 200 here again: a new change, not the
   first one asked about again */
it("the same change made again after a lost answer is done, not answered from before", async () => {
  const g = open("goal");
  await settle();
  next = [lost];
  expect(await change("goal", goal(100), goal(200))).toEqual({ result: "ok" });
  elsewhere("goal", goal(100));
  await reload();
  expect(g().value).toEqual(goal(100));
  expect(await change("goal", goal(100), goal(200))).toEqual({ result: "ok" });
  expect(server.values.goal).toEqual(goal(200));
  expect(g().value).toEqual(goal(200));
});
