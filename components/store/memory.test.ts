/* What the pages have of the store's values (memory.ts), against a small stand-in for Bastah's server that does a change
   as the real one does (ops.ts) and answers a repeated request with its first answer (server/onceKey.ts). This project
   tests without a page, so React's two hooks here have a stand-in too. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { valueVersion } from "@/server/storeVersion";
import type { Reminder } from "../records";
import type { DesignOp } from "./design";
import type { Kind, Kinds, ListRule, OneKind } from "./kinds";
import type { Op, OpRule } from "./ops";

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

const { holdOver, itemsOf, kindIn, OPS, readOp, runOps, savedNow, tempId } = await import("./ops");
const { KIND_KEYS, KIND_NAMES, isList, keyOf, KINDS, LISTS, readKind } = await import("./kinds");
/* the ones a page asks for together */
const SMALL = KIND_NAMES.filter((k) => !KINDS[k].asked);
const { linkOp } = await import("./setup");
const { REQUEST_KEY } = await import("../sendChange");

/* ---------------- the server ---------------- */
let server: { rev: number; saved: Record<string, string>; answers: Map<string, string> };
type Call = { method: string; path: string; body: string; key: string | null; ops: Op[] };
let calls: Call[] = [];
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const version = (text: string | undefined | null) => (text ? valueVersion(text) : "");
const has = <K extends Kind>(k: K) => readKind(k, server.saved[keyOf(k)] ?? null);
const textOf = <K extends Kind>(k: K, v: Kinds[K]) => (isList(k) ? JSON.stringify(v) : (KINDS[k as OneKind].write as (v: unknown) => string)(v));
/** Changed by somebody else: another device, an order, Diwan */
const elsewhere = <K extends Kind>(k: K, v: Partial<Kinds[K]>) => {
  server.saved = { ...server.saved, [keyOf(k)]: textOf(k, (Array.isArray(v) ? v : { ...has(k), ...v }) as Kinds[K]) };
  server.rev++;
};
async function serve(c: Call): Promise<Response> {
  const { rev, saved } = server;
  if (c.method === "GET") {
    const ask = new URL(c.path, "https://x.test").searchParams;
    const kinds = (ask.get("of") ?? "").split(",") as Kind[];
    const versions = Object.fromEntries(kinds.map((k) => [k, version(saved[keyOf(k)])]));
    const same = kinds.filter((k) => (ask.get("have") ?? "").split(",").includes(`${k}:${versions[k]}`));
    return json(200, { result: "ok", rev, values: Object.fromEntries(kinds.filter((k) => !same.includes(k)).map((k) => [k, has(k)])), versions, same });
  }
  const again = server.answers.get(`${c.key} ${c.body}`);
  if (again) return new Response(again, { status: 200 });
  const held = holdOver(async (key) => saved[key] ?? null, Date.now());
  const step = (k: Kind, to = saved[keyOf(k)]) => ({ [k]: { from: version(saved[keyOf(k)]), to: version(to) } });
  const did = await runOps(held, c.ops, { now: Date.now(), facts: {} });
  if ("no" in did) {
    const op = c.ops.find((o) => o.id === did.id) as Op;
    return did.no === "changed" ? json(409, { result: "changed", kind: op.kind, rev, versions: step(op.kind), ...(await savedNow(held, op, op.id)) }) : json(400, { result: did.no });
  }
  const written = await held.written();
  if (written.length) server.rev++;
  server.saved = { ...saved, ...Object.fromEntries(written.map((w) => [w.key, w.text])) };
  const told = [...new Set([...c.ops.map((o) => o.kind), ...[...KIND_NAMES, "reminders" as const].filter((k) => written.some((w) => w.key === keyOf(k)))])];
  const values: Record<string, unknown> = {};
  for (const k of told) if (!isList(k)) values[k] = await kindIn(held, k);
  const said = { result: "ok", rev: server.rev, now: Date.now(), versions: Object.assign({}, ...told.map((k) => step(k, server.saved[keyOf(k)]))), values, items: await itemsOf(held, c.ops), ...(did.data ? { data: did.data } : {}) };
  server.answers.set(`${c.key} ${c.body}`, JSON.stringify(said));
  return json(200, said);
}
/* what happens to the next requests, in their order (then: served) */
let next: ((c: Call) => Response | Promise<Response>)[] = [];
const noAnswer = () => {
  throw new Error("offline");
};
const lost = async (c: Call) => (await serve(c), noAnswer());
/** Answered (as the server was when asked, or when let go: `late`) only once it is let go */
function held(o: { late?: boolean } = {}) {
  let go = () => {};
  const wait = new Promise<void>((r) => (go = r));
  next.push(async (c) => {
    if (o.late) return wait.then(() => serve(c));
    const r = await serve(c);
    return wait.then(() => r);
  });
  return () => go();
}
vi.stubGlobal("fetch", async (url: string, o: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
  if (!url.startsWith("/api/store/")) return json(200, {});
  const c: Call = { method: o.method ?? "GET", path: url, body: o.body ?? "", key: o.headers?.[REQUEST_KEY] ?? null, ops: [] };
  if (o.body) c.ops = (JSON.parse(o.body) as { do: unknown[] }).do.map((x) => readOp(x) as Op);
  calls.push(c);
  return (next.shift() ?? serve)(c);
});

const { installAccounts, signInAs } = await import("../demoSandbox");
const { gateChanges, NOTE, sendAgain, stopSending, whenSignedOut } = await import("../session");
const { addItem, change, changedOutside, changesDone, changing, kindNow, listen, onItsWay, ready, reload, removeItem, restoreItem, send, sendOnLast, setItem, undone, useKind, versionNow } = await import("./memory");
const { designMine } = await import("./design");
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
const posts = () => calls.filter((c) => c.method === "POST");
const sent = () => posts().flatMap((c) => c.ops);
const KEPT = { result: "ok", data: {} };
const goal = (amount: number) => ({ amount });

const reminder = (id: number, more: Partial<Reminder> = {}): Reminder => ({ id, name: `R${id}`, amount: 1, unit: 0, channel: 0, discount: 0, active: true, ...more });
const REMINDERS = [reminder(1), reminder(2), reminder(3)];
const [one, two, three] = REMINDERS;

let n = 0;
beforeEach(() => {
  server = { rev: 1, saved: { "seen-goal": "100", "seen-reminders": JSON.stringify(REMINDERS) }, answers: new Map() };
  sendAgain();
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
    expect(g()).toMatchObject({ state: "loading", value: goal(0), shown: goal(0), going: null, v: null });
    expect(kindNow("goal")).toBeNull();
    await settle();
    expect(g()).toMatchObject({ state: "ready", value: goal(100), shown: goal(100), going: null, v: version("100") });
    expect(p().state).toBe("ready");
    expect(kindNow("goal")).toEqual(goal(100));
    open("qr");
    await settle();
    expect(calls.map((c) => c.path)).toEqual([`/api/store/kinds?of=${SMALL.join(",")}`]);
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
    await ready("goal");
    calls = [];
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3_600_000 });
    win.dispatchEvent(new Event("online"));
    doc.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(calls).toEqual([]);
  });

});

describe("a change", () => {
  it("the server's own error twice: not said to be the connection, and pressed again it is the same request", async () => {
    await ready("goal");
    calls = [];
    const broken = () => json(503, { result: "busy" });
    next = [noAnswer, broken];
    const o = await change("goal", goal(100), goal(200));
    expect([o, undone(o)]).toEqual([{ result: "failed" }, "failed"]);
    next = [broken, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
    expect(new Set(posts().map((c) => c.key)).size).toBe(1);
  });

  it("sends only the fields that differ, as he saw them and as he wants them", async () => {
    const q = open("qr");
    await settle();
    expect(await change("qr", q().value, { ...q().value, color: "brand" })).toEqual(KEPT);
    expect(sent()).toEqual([{ op: "set", kind: "qr", id: "main", was: { color: "ink" }, set: { color: "brand" } }]);
    expect(calls[1].path).toBe("/api/store/change/qr/main");
    expect(calls[1].key).toBeTruthy();
    expect(q()).toMatchObject({ state: "ready", value: { logo: false, color: "brand" }, going: null });
  });

  it("of nothing sends nothing", async () => {
    await ready("goal");
    expect(await change("goal", goal(100), goal(100))).toEqual(KEPT);
    expect(sent()).toEqual([]);
  });

  it("shows on its way at once, beside the server's value, and draws the page again", async () => {
    const g = open("goal");
    await settle();
    react.drawn = 0;
    const letGo = held({ late: true });
    const job = change("goal", goal(100), goal(200));
    expect(g()).toMatchObject({ state: "ready", value: goal(100), going: goal(200) });
    expect(react.drawn).toBe(1);
    letGo();
    await job;
    expect(g()).toMatchObject({ state: "ready", value: goal(200), going: null });
    expect(react.drawn).toBe(2);
  });

  it("refused: what it showed is taken off, and why is said", async () => {
    elsewhere("pause", { on: true, ready: true });
    const p = open("pause");
    await settle();
    next = [() => json(409, { result: "not-ready", missing: ["pay", "setup"], why: { steps: ["pay"] } })];
    const job = change("pause", p().value, { ...p().value, on: false });
    expect(p().going).toEqual({ on: false });
    expect(await job).toMatchObject({ result: "refused", missing: ["pay", "setup"] });
    expect(p()).toMatchObject({ state: "ready", value: { on: true, ready: true }, going: null });
    /* a need this page has no words for: refused, without a list that would leave it out */
    next = [() => json(409, { result: "not-ready", missing: ["pay", "something new"] })];
    const r = await change("pause", p().value, { ...p().value, on: false });
    expect(r.result).toBe("refused");
    expect(r).not.toHaveProperty("missing");
  });

  it("refused as signed out: said to the accounts", async () => {
    await ready("goal");
    next = [() => json(401, { result: "signed-out" })];
    expect(await change("goal", goal(100), goal(5))).toEqual({ result: "refused", code: "signed-out" });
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
    expect(await a).toEqual(KEPT);
    await settle();
    expect(sent()).toHaveLength(2);
    expect(q()).toMatchObject({ value: { logo: true, color: "ink" }, going: { logo: false, color: "brand" } });
    second();
    expect(await b).toEqual(KEPT);
    expect(q()).toMatchObject({ value: { logo: false, color: "brand" }, going: null });
  });

  it("the first of two refused: only its own part is taken off, and the second still goes", async () => {
    const q = open("qr");
    await settle();
    next = [() => json(409, { result: "off" })];
    const second = held({ late: true });
    const a = change("qr", { logo: false, color: "ink" }, { logo: true, color: "ink" });
    const b = change("qr", { logo: true, color: "ink" }, { logo: true, color: "brand" });
    expect(await a).toEqual({ result: "refused", code: "off" });
    expect(q().going).toEqual({ color: "brand" });
    second();
    expect(await b).toEqual(KEPT);
    expect(has("qr")).toEqual({ logo: false, color: "brand" });
  });

  it("two kinds do not wait for each other", async () => {
    await ready("goal");
    const letGo = held({ late: true });
    const a = change("goal", goal(100), goal(7));
    expect(await change("qr", has("qr"), { ...has("qr"), logo: true })).toEqual(KEPT);
    letGo();
    expect(await a).toEqual(KEPT);
  });

  it("changed elsewhere since he saw it: not kept, and the page has the newer value; another field is no conflict", async () => {
    const g = open("goal");
    const q = open("qr");
    await settle();
    elsewhere("goal", goal(300));
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "changed" });
    expect(has("goal")).toEqual(goal(300));
    expect(g()).toMatchObject({ state: "ready", value: goal(300), going: null });
    /* tried again on what is there now */
    expect(await change("goal", g().value, goal(200))).toEqual(KEPT);
    elsewhere("qr", { logo: true });
    expect(await change("qr", q().value, { ...q().value, color: "brand" })).toEqual(KEPT);
    expect(q().value).toEqual({ logo: true, color: "brand" });
  });

  it("an Undo says kept, changed since, no connection or refused", () => {
    expect([{ result: "ok" as const, data: {} }, { result: "changed" as const }, { result: "refused" as const }, { result: "offline" as const }].map((o) => undone(o))).toEqual([true, false, "refused", "offline"]);
    const why = () => "Taken";
    expect(undone({ result: "refused", code: "code-taken" }, { "code-taken": why })).toEqual({ why });
    expect(undone({ result: "refused", code: "other" }, { "code-taken": why })).toBe("refused");
  });

  it("no connection: sent once more, not kept, and not sent later by itself", async () => {
    const g = open("goal");
    await settle();
    calls = [];
    next = [noAnswer, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    expect(calls.map((c) => c.method)).toEqual(["POST", "POST"]);
    expect([calls[1].key, calls[1].body]).toEqual([calls[0].key, calls[0].body]);
    expect(g()).toMatchObject({ state: "ready", value: goal(100), going: null });
    win.dispatchEvent(new Event("online"));
    await settle();
    expect(sent()).toHaveLength(2);
    expect(has("goal")).toEqual(goal(100));
  });

  it.each([["before it was done", noAnswer], ["after it was done", lost], ["by the server's own error", () => json(503, { result: "busy" })]])("its answer lost once, %s: the same request again, done once", async (_, no) => {
    const g = open("goal");
    await settle();
    calls = [];
    next = [no];
    expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
    expect(calls.map((c) => c.method)).toEqual(["POST", "POST"]);
    expect([calls[1].key, calls[1].body]).toEqual([calls[0].key, calls[0].body]);
    expect(g()).toMatchObject({ state: "ready", value: goal(200), going: null });
    expect(server.rev).toBe(2);
  });

  it("lost twice, and pressed again: the same request", async () => {
    await ready("goal");
    calls = [];
    next = [lost, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
    expect(new Set(posts().map((c) => `${c.key} ${c.body}`)).size).toBe(1);
    expect(kindNow("goal")).toEqual(goal(200));
    expect(server.rev).toBe(2);
  });

  it("lost twice, put back on another device, and pressed again before this page heard of it: done now, not said to be", async () => {
    const g = open("goal");
    await settle();
    next = [lost, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    elsewhere("goal", goal(100));
    expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
    expect([has("goal"), g().value]).toEqual([goal(200), goal(200)]);
  });

  it("lost twice, and something else saved there since: his same words say so, and the page has the newer value", async () => {
    const g = open("goal");
    await settle();
    next = [lost, noAnswer];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
    elsewhere("goal", goal(700));
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "changed" });
    expect([has("goal"), g().value]).toEqual([goal(700), goal(700)]);
  });

  it("of nothing, with something that goes with it: that alone is sent", async () => {
    await ready("goal", "reminders");
    const also: Op[] = [{ op: "set", kind: "qr", id: "main", was: { logo: false }, set: { logo: true } }];
    expect((await change("goal", goal(100), goal(100), { also })).result).toBe("ok");
    expect((await setItem("reminders", one, one, { also: [{ op: "set", kind: "goal", id: "main", was: { amount: 100 }, set: { amount: 5 } }] })).result).toBe("ok");
    expect(posts().map((c) => c.path)).toEqual(["/api/store/change/qr/main", "/api/store/change/goal/main"]);
    expect([has("qr").logo, has("goal")]).toEqual([true, goal(5)]);
  });

  it("with the page closing: sent once", async () => {
    await ready("goal");
    next = [noAnswer];
    expect(await change("goal", goal(100), goal(200), { leaving: true })).toEqual({ result: "offline" });
    expect(sent()).toHaveLength(1);
  });

  it("another account while its answer was waited for: not sent again as the next merchant's", async () => {
    await ready("goal");
    next = [() => (signInAs(`c${n}@x.com`), noAnswer())];
    expect(await change("goal", goal(100), goal(200))).toEqual({ result: "refused" });
    expect(sent()).toHaveLength(1);
  });

  it("another account while a lost one was sent first: his new words are not sent as the next merchant's", async () => {
    await ready("reminders");
    const id = tempId();
    const value = { name: "Secret of A", amount: 2, unit: 1 as const, channel: 0 as const, discount: 0, active: true };
    next = [noAnswer, noAnswer];
    expect(await addItem("reminders", id, value)).toEqual({ result: "offline" });
    next = [async (c) => {
      const r = await serve(c);
      signInAs(`g${n}@x.com`);
      return r;
    }];
    calls = [];
    expect(await addItem("reminders", id, { ...value, name: "Secret of A, 2" })).toEqual({ result: "refused" });
    expect(posts()).toHaveLength(1);
  });

  it("on its way: a page opened again meanwhile can wait for its answer", async () => {
    await ready("goal");
    expect(onItsWay("pause")).toBeNull();
    const letGo = held({ late: true });
    next.push(() => json(409, { result: "off" }));
    const job = change("pause", { on: false, ready: false }, { on: true, ready: false });
    const again = change("pause", { on: true, ready: false }, { on: false, ready: false });
    expect(onItsWay("goal")).toBeNull();
    const heard = onItsWay("pause");
    letGo();
    expect(await job).toEqual(KEPT);
    expect(await heard).toEqual(await again);
    expect(await heard).toEqual({ result: "refused", code: "off" });
    expect(onItsWay("pause")).toBeNull();
  });

  describe("with a picture still in it", () => {
    const data = "data:image/png;base64,AAAA";
    const url = `/media/${"a".repeat(24)}`;
    const stamp = async () => {
      await ready("goal");
      const inv = kindNow("invoice") as Kinds["invoice"];
      return change("invoice", inv, { ...inv, stampImage: data, customTitle: "A" });
    };

    it("the picture goes first, and the change carries its address", async () => {
      media.answer = { url };
      expect(await stamp()).toEqual(KEPT);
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
    await ready("invoice");
    const said: string[] = [];
    const hear = (e: Event) => said.push((e as CustomEvent<string>).detail);
    win.addEventListener(NOTE, hear);
    next = [async (c) => json(200, { ...((await (await serve(c)).json()) as object), gone: ["pic1", 7] })];
    const inv = kindNow("invoice") as Kinds["invoice"];
    expect(await change("invoice", inv, { ...inv, watermarkImage: `/media/${"b".repeat(24)}` })).toEqual({ ...KEPT, gone: ["pic1"] });
    await settle();
    win.removeEventListener(NOTE, hear);
    expect(said).toEqual([{ what: "picture-gone" }]);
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
    expect(await job).toEqual(KEPT);
    expect(g()).toMatchObject({ state: "ready", value: goal(300), going: null });
  });
});

it("a read that found the same as the page asked with, answered once the page has another value: asked again", async () => {
  const g = open("goal");
  await settle();
  const letGo = held({ late: true });
  const read = reload();
  await settle();
  await change("goal", goal(100), goal(200));
  elsewhere("goal", goal(100));
  letGo();
  await read;
  await settle();
  expect(g().value).toEqual(goal(100));
  expect(kindNow("goal")).toEqual(has("goal"));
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

    const B = { rev: 1, saved: { "seen-goal": "5" }, answers: new Map<string, string>() };
    server = B;
    calls = [];
    signInAs(`b${n}@x.com`);
    expect(g()).toMatchObject({ state: "loading", value: goal(0), going: null });
    await settle();
    expect(g()).toMatchObject({ state: "ready", value: goal(5), going: null });
    /* the next merchant's own change does not wait for them, nor shows what they set */
    expect(await change("goal", goal(5), goal(6))).toEqual(KEPT);
    expect(g()).toMatchObject({ state: "ready", value: goal(6), going: null });
    read();
    kept();
    expect(await a).toEqual({ result: "refused" });
    /* the one still waiting its turn is never sent as the next merchant's */
    expect(await queued).toEqual({ result: "refused" });
    await settle();
    expect(g()).toMatchObject({ state: "ready", value: goal(6), going: null });
    expect(sent()).toHaveLength(1);
    expect(has("goal")).toEqual(goal(6));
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
    await ready("goal");
    await change("goal", goal(100), goal(4321));
    next = [() => json(409, { result: "off" })];
    await change("qr", has("qr"), { ...has("qr"), logo: true });
    next = [noAnswer, noAnswer];
    await change("qr", has("qr"), { ...has("qr"), logo: true });
    expect(FakeChannel.open.map((c) => c.name)).toEqual(["bastah-store"]);
    expect(FakeChannel.posted).toEqual([["goal"]]);
  });

  it("told of a change from outside: read again here when a page asked for it, and said to them", async () => {
    const g = open("goal");
    await settle();
    calls = [];
    elsewhere("goal", goal(900));
    changedOutside(["goal", "reminders"]);
    await settle();
    expect(g().value).toEqual(goal(900));
    expect(calls).toHaveLength(1);
    expect(calls[0].path).not.toContain("reminders");
    expect(FakeChannel.posted).toEqual([["goal", "reminders"]]);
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
  await ready("goal");
  await change("goal", goal(100), goal(4321));
  next = [noAnswer, noAnswer];
  await change("qr", has("qr"), { ...has("qr"), color: "brand" });
  const all = [...local.kept, ...win.sessionStorage.kept].map(([k, v]) => `${k}=${v}`);
  expect(all.filter((x) => KIND_KEYS.some((k) => x.includes(k)) || /4321|"brand"/.test(x))).toEqual([]);
});

/* Set to 200 with its answer lost, put back to 100 on another device, then set to 200 here again: a new change, not the
   first one asked about again */
it("the same change made again after a lost answer is done, not answered from before", async () => {
  const g = open("goal");
  await settle();
  next = [lost];
  expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
  elsewhere("goal", goal(100));
  await reload();
  expect(g().value).toEqual(goal(100));
  expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
  expect(has("goal")).toEqual(goal(200));
  expect(g().value).toEqual(goal(200));
});

describe("which kinds are asked for", () => {
  const paths = () => calls.map((c) => c.path.replace(/&have=.*/, " +have"));
  const small = `/api/store/kinds?of=${SMALL.join(",")}`;

  it("a small one brings the small ones, a list comes alone, and those of one moment go together", async () => {
    const l = open("reminders");
    await settle();
    expect(paths()).toEqual(["/api/store/kinds?of=reminders"]);
    expect(l()).toMatchObject({ state: "ready", value: REMINDERS, shown: REMINDERS, going: null });
    open("goal");
    await settle();
    expect(paths()[1]).toBe(small);
    open("goal");
    open("repurchase");
    await settle();
    expect(paths().slice(2)).toEqual(["/api/store/kinds?of=repurchase"]);
    signInAs(`d${n}@x.com`);
    calls = [];
    open("reminders");
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toContain("reminders");
  });

  it("one asked for while another is on its way does not wait for it, nor asks for it again", async () => {
    const letGo = held();
    const g = open("goal");
    await settle();
    const l = open("reminders");
    await settle();
    expect(g().state).toBe("loading");
    expect(l().state).toBe("ready");
    const both = ready("goal", "reminders");
    letGo();
    expect(await both).toBe(true);
    expect(paths()).toEqual([small, "/api/store/kinds?of=reminders"]);
  });

  it("one that can't be read leaves the others as they are, and its button asks for it alone", async () => {
    const g = open("goal");
    await settle();
    next = [noAnswer];
    const l = open("reminders");
    await settle();
    expect([g().state, l().state]).toEqual(["ready", "failed"]);
    expect(await ready("goal")).toBe(true);
    calls = [];
    await reload(["reminders"]);
    expect(l().state).toBe("ready");
    expect(paths()).toEqual(["/api/store/kinds?of=reminders"]);
  });

  it("ready says no when it can't be read, or when the account changed meanwhile", async () => {
    next = [noAnswer];
    expect(await ready("reminders")).toBe(false);
    const letGo = held();
    const waits = ready("goal");
    await settle();
    signInAs(`e${n}@x.com`);
    letGo();
    expect(await waits).toBe(false);
  });

  it("what the page has already is not sent again, and stays the same object", async () => {
    const l = open("reminders");
    open("goal");
    await settle();
    const before = l().value;
    calls = [];
    const answers: { same: string[]; values: object }[] = [];
    next = [async (c) => {
      const r = await serve(c);
      answers.push(await r.clone().json());
      return r;
    }];
    elsewhere("goal", goal(300));
    await reload();
    expect(answers[0].values).toEqual({ goal: goal(300) });
    expect(answers[0].same).toContain("reminders");
    expect(l().value).toBe(before);
    expect(kindNow("goal")).toEqual(goal(300));
  });

  it("twenty changes of other kinds bring a list's value once", async () => {
    const l = open("reminders");
    await settle();
    let brought = 0;
    const count = async (c: Call) => {
      const r = await serve(c);
      if ("reminders" in ((await r.clone().json()) as { values: object }).values) brought++;
      return r;
    };
    await ready("goal");
    for (let i = 0; i < 20; i++) {
      await change("goal", kindNow("goal") as Kinds["goal"], goal(200 + i));
      next = [count];
      await reload(["reminders"]);
    }
    expect(brought).toBe(0);
    elsewhere("reminders", [one]);
    next = [count];
    await reload(["reminders"]);
    expect([brought, l().value]).toEqual([1, [one]]);
  });

  it("switched off: never asked for, also after the connection is back and another account", async () => {
    first(() => useKind("goal", false));
    win.dispatchEvent(new Event("online"));
    await settle();
    signInAs(`f${n}@x.com`);
    await settle();
    expect(calls).toEqual([]);
    expect(useKind("goal", false)).toMatchObject({ state: "loading" });
  });

  it("listen: asks, tells of its own changes only, and stops", async () => {
    let told = 0;
    const stop = listen("reminders", () => void told++);
    await settle();
    expect([told, kindNow("reminders")]).toEqual([1, REMINDERS]);
    await ready("goal");
    await change("goal", goal(100), goal(200));
    expect(told).toBe(1);
    await setItem("reminders", one, { ...one, active: false });
    expect(told).toBe(2);
    stop();
    await setItem("reminders", { ...one, active: false }, one);
    expect(told).toBe(2);
  });
});

describe("a list", () => {
  const list = async () => {
    const l = open("reminders");
    await settle();
    calls = [];
    return l;
  };

  it("one item changed: only its field is sent, and the list has it without being read again", async () => {
    const l = await list();
    const r = await setItem("reminders", two, { ...two, active: false });
    expect(r).toEqual({ ...KEPT, items: { reminders: [{ id: "2", at: 1, value: { ...two, active: false } }] } });
    expect(sent()).toEqual([{ op: "set", kind: "reminders", id: "2", was: { active: true }, set: { active: false } }]);
    expect(calls.map((c) => c.path)).toEqual(["/api/store/change/reminders/2"]);
    expect(l().value).toEqual([one, { ...two, active: false }, three]);
    expect(l().v).toBe(version(server.saved["seen-reminders"]));
  });

  it("deleted, shown so at once, and brought back to its place", async () => {
    const l = await list();
    const letGo = held({ late: true });
    const job = removeItem("reminders", 2);
    expect([l().value, l().shown]).toEqual([REMINDERS, [one, three]]);
    letGo();
    expect((await job).result).toBe("ok");
    expect([l().value, l().shown]).toEqual([[one, three], [one, three]]);
    expect(await restoreItem("reminders", 2)).toMatchObject({ result: "ok" });
    expect(l().value).toEqual(REMINDERS);
    expect(calls).toHaveLength(2);
  });

  it("a change that shows at once is taken off when it is refused", async () => {
    const l = await list();
    next = [() => json(409, { result: "off" })];
    const job = setItem("reminders", two, { ...two, active: false }, { show: (all) => all.filter((x) => x.id !== 2) });
    expect(l().shown).toEqual([one, three]);
    expect(await job).toEqual({ result: "refused", code: "off" });
    expect(l().shown).toBe(l().value);
  });

  it("changed elsewhere: the item as it is now, or null when it is gone, and the list with it", async () => {
    const l = await list();
    elsewhere("reminders", [one, { ...two, active: false, name: "New" }, three]);
    expect(await setItem("reminders", two, { ...two, name: "Mine" })).toEqual({ result: "changed", items: { reminders: [{ id: "2", at: 1, value: { ...two, active: false, name: "New" } }] } });
    await settle();
    expect(l().value[1].name).toBe("New");
    elsewhere("reminders", [one, three]);
    expect(await setItem("reminders", two, { ...two, name: "Mine" })).toEqual({ result: "changed", items: { reminders: [{ id: "2", at: -1, value: null }] } });
    await settle();
    expect(l().value).toEqual([one, three]);
  });

  it("whose list was changed elsewhere before it is read again, and shows at once until then", async () => {
    const l = await list();
    elsewhere("reminders", [...REMINDERS, reminder(4)]);
    const change = held();
    const read = held();
    const job = removeItem("reminders", 1);
    change();
    expect((await job).result).toBe("ok");
    expect(l().shown).toEqual([two, three]);
    read();
    await settle();
    expect(l().value).toEqual([two, three, reminder(4)]);
    expect(l().shown).toBe(l().value);
  });

  it("a design the server put right without room to say how: answered once it is read again, so his next change names the version it left", async () => {
    await ready("draft", "design", "pages", "themes", "setup");
    const op = { op: "language", kind: "design", id: "main", was: "ar", set: "both" } as DesignOp;
    next.push(async () => {
      const [from, text] = [version(server.saved[keyOf("draft")]), JSON.stringify({ language: "both" })];
      server.saved = { ...server.saved, [keyOf("draft")]: text };
      return json(200, { result: "ok", rev: ++server.rev, now: Date.now(), versions: { draft: { from, to: version(text) } }, values: {}, items: {}, data: { fixed: null } });
    });
    const read = held();
    const job = send([op], { mine: designMine(op) });
    await settle();
    expect(onItsWay("design")).not.toBeNull();
    read();
    expect(await job).toEqual({ result: "ok", data: { fixed: null } });
    expect(versionNow("draft")).toBe(version(server.saved[keyOf("draft")]));
    expect(versionNow("draft")).not.toBe("");
  });

  it("the page's own way to bring its values up to date, only from the version it has", async () => {
    const l = await list();
    (OPS as Record<string, unknown>).reminders = { empty: { read: (v) => v as Op, run: async (held) => (held.setRows("reminders", []), { data: { gone: 3 } }) } satisfies OpRule };
    const mine = vi.fn((had: Partial<Kinds>, r: { data: Record<string, unknown> }) => ({ reminders: (had.reminders ?? []).slice(Number(r.data.gone)) }));
    const empty = { op: "empty", kind: "reminders", id: "many" } as Op;
    const emptyToo = { ...empty, id: "all" };
    expect(await send([empty], { mine })).toEqual({ result: "ok", items: expect.anything(), data: { gone: 3 } });
    expect(mine).toHaveBeenCalledWith({ reminders: REMINDERS }, expect.objectContaining({ data: { gone: 3 } }));
    expect([l().value, calls.length]).toEqual([[], 1]);
    elsewhere("reminders", REMINDERS);
    await send([emptyToo], { mine });
    await settle();
    expect(mine.mock.calls[1][0]).toEqual({});
    expect(l().value).toEqual([]);
    Reflect.deleteProperty(OPS, "reminders");
  });

  it("and it is given what the change goes by beside it, though the answer does not name it", async () => {
    await list();
    await ready("goal");
    (OPS as Record<string, unknown>).reminders = { empty: { read: (v) => v as Op, run: async (held) => held.setRows("reminders", []) } satisfies OpRule };
    const mine = vi.fn((_had: Partial<Kinds>) => ({ reminders: [] }));
    expect((await send([{ op: "empty", kind: "reminders", id: "many" } as Op], { mine })).result).toBe("ok");
    expect(mine.mock.calls[0][0]).toMatchObject({ reminders: REMINDERS, goal: kindNow("goal") });
    Reflect.deleteProperty(OPS, "reminders");
  });

  it("of several kinds: waits for all of them, is one request, and is done whole or not at all", async () => {
    const l = await list();
    await ready("goal");
    const letGo = held({ late: true });
    const a = change("goal", goal(100), goal(150));
    const b = setItem("reminders", one, { ...one, name: "New" }, { also: [{ op: "set", kind: "goal", id: "main", was: { amount: 150 }, set: { amount: 200 } }] });
    await settle();
    expect(posts()).toHaveLength(1);
    expect(changing()).toBe(true);
    letGo();
    await a;
    expect((await b).result).toBe("ok");
    expect(posts()).toHaveLength(2);
    expect([kindNow("goal"), l().value[0].name]).toEqual([goal(200), "New"]);
    expect((await setItem("reminders", { ...one, name: "New" }, { ...one, name: "Two" }, { also: [{ op: "set", kind: "goal", id: "main", was: { amount: 1 }, set: { amount: 2 } }] })).result).toBe("changed");
    expect(has("reminders")[0].name).toBe("New");
  });

  it("changesDone waits for all of them, also one made meanwhile", async () => {
    await list();
    const [a, b] = [held({ late: true }), held({ late: true })];
    let done = false;
    void removeItem("reminders", 1);
    const all = changesDone().then((answered) => {
      done = true;
      return answered;
    });
    void removeItem("reminders", 2);
    a();
    await settle();
    expect([done, changing()]).toEqual([false, true]);
    b();
    expect([await all, changing()]).toEqual([true, false]);
    /* one with no answer may not be kept */
    next = [noAnswer, noAnswer];
    void setItem("reminders", one, { ...one, active: false });
    expect(await changesDone()).toBe(false);
  });
});

describe("a tab that may not send", () => {
  const list = async () => {
    const l = open("reminders");
    await settle();
    return l;
  };
  const leave = () => {
    const e = new Event("beforeunload", { cancelable: true });
    win.dispatchEvent(e);
    return e.defaultPrevented ? "asks" : "goes";
  };
  afterEach(() => gateChanges(() => true));

  it("another tab took its place: what is pressed is refused and never sent, also later; what was pressed before still goes", async () => {
    const l = await list();
    const letGo = held({ late: true });
    const before = [removeItem("reminders", 1), removeItem("reminders", 2)];
    gateChanges(() => false);
    const after = [removeItem("reminders", 3), change("goal", goal(100), goal(5)), setItem("reminders", three, { ...three, name: "New" }), addItem("reminders", tempId(), { name: "Mine" })];
    expect(await Promise.all(after)).toEqual(Array(4).fill({ result: "refused" }));
    expect(l().shown.map((x) => x.id)).toEqual([3]);
    letGo();
    expect((await Promise.all(before)).map((x) => x.result)).toEqual(["ok", "ok"]);
    gateChanges(() => true);
    await settle();
    expect(sent().map((o) => o.id)).toEqual(["1", "2"]);
  });

  it("the session is gone: the changes waiting their turn are not sent and nothing is asked; the same account goes on where it was", async () => {
    const l = await list();
    next = [() => json(401, { result: "none" })];
    const both = [removeItem("reminders", 1), removeItem("reminders", 2)];
    expect((await Promise.all(both)).map((x) => x.result)).toEqual(["refused", "refused"]);
    expect(posts()).toHaveLength(1);
    calls = [];
    const late = open("goal");
    await reload();
    expect([await ready("goal"), late().state, calls.length]).toEqual([false, "loading", 0]);
    expect((await removeItem("reminders", 1)).result).toBe("refused");
    sendAgain();
    await reload();
    expect(late()).toMatchObject({ state: "ready", value: goal(100) });
    expect((await removeItem("reminders", 1)).result).toBe("ok");
    expect(l().value.map((x) => x.id)).toEqual([2, 3]);
  });

  it("signed out, the page that is leaving never shows this browser's own store", async () => {
    local.kept.set("seen-goal", "777");
    const g = open("goal");
    await settle();
    stopSending();
    signInAs(null);
    await settle();
    expect(g()).toMatchObject({ state: "loading", value: goal(0) });
    local.kept.delete("seen-goal");
  });

  it("a Save whose answer was lost is still known after a session that was his all the same", async () => {
    await list();
    next = [lost, noAnswer, () => json(401, { result: "none" })];
    expect((await setItem("reminders", one, { ...one, name: "Second" })).result).toBe("offline");
    expect((await setItem("reminders", one, { ...one, name: "Third" })).result).toBe("refused");
    sendAgain();
    calls = [];
    expect((await setItem("reminders", one, { ...one, name: "Third" })).result).toBe("ok");
    expect(sent()).toMatchObject([{ set: { name: "Second" } }, { was: { name: "Second" }, set: { name: "Third" } }]);
  });

  it("closing the page asks while a change is on its way, not after its answer nor once this tab is over", async () => {
    await ready("goal");
    expect(leave()).toBe("goes");
    const letGo = held();
    const job = change("goal", goal(100), goal(5));
    expect(leave()).toBe("asks");
    letGo();
    await job;
    expect(leave()).toBe("goes");
    void change("goal", goal(5), goal(6));
    stopSending();
    expect(leave()).toBe("goes");
    sendAgain();
    expect(leave()).toBe("asks");
    await changesDone();
  });
});

/* The same for what there is one of: the setup's steps, the delivery, the invoice */
describe("a change after one that had no answer", () => {
  const off = async (job: Promise<unknown>) => expect(await job).toEqual({ result: "offline" });
  const qr = { logo: false, color: "ink" as const };
  beforeEach(async () => void (await ready("goal", "qr", "setup")));

  it.each([["it was done", lost], ["it was not", noAnswer]])("other words for the same field, and %s: his last words are what is kept", async (_, how) => {
    next = [how, noAnswer];
    await off(change("goal", goal(100), goal(200)));
    expect(await change("goal", goal(100), goal(300))).toEqual(KEPT);
    expect([has("goal"), kindNow("goal")]).toEqual([goal(300), goal(300)]);
  });

  it("put back as he saw it: the lost one is undone", async () => {
    next = [lost, noAnswer];
    await off(change("goal", goal(100), goal(200)));
    expect(await change("goal", goal(100), goal(100))).toEqual(KEPT);
    expect(has("goal")).toEqual(goal(100));
    calls = [];
    expect(await change("goal", goal(100), goal(100))).toEqual(KEPT);
    expect(calls).toEqual([]);
  });

  it("another field: the lost one is not sent, and is still known when its field is changed again", async () => {
    next = [lost, noAnswer];
    await off(change("qr", qr, { ...qr, logo: true }));
    calls = [];
    expect((await change("qr", qr, { ...qr, color: "brand" })).result).toBe("ok");
    expect(sent()).toMatchObject([{ set: { color: "brand" } }]);
    next = [lost, noAnswer];
    await off(change("qr", { ...qr, color: "brand" }, qr));
    expect((await change("qr", { ...qr, color: "brand" }, { ...qr, color: "brand" })).result).toBe("ok");
    expect(has("qr")).toEqual({ logo: false, color: "brand" });
  });

  it("changed elsewhere after the lost one was done: said, never written over", async () => {
    next = [lost, noAnswer];
    await off(change("goal", goal(100), goal(200)));
    elsewhere("goal", goal(700));
    expect((await change("goal", goal(100), goal(300))).result).toBe("changed");
    expect(has("goal")).toEqual(goal(700));
  });

  it("still no answer: his new words are not sent", async () => {
    next = [lost, noAnswer];
    await off(change("goal", goal(100), goal(200)));
    calls = [];
    next = [noAnswer, noAnswer];
    await off(change("goal", goal(100), goal(300)));
    expect(sent()).toMatchObject([{ set: goal(200) }, { set: goal(200) }]);
    expect((await change("goal", goal(100), goal(300))).result).toBe("ok");
    expect(has("goal")).toEqual(goal(300));
  });

  it("what goes with it is done once, and with his new words when it is another", async () => {
    const also = (logo: boolean): Op[] => [{ op: "set", kind: "qr", id: "main", was: { logo: false }, set: { logo } }];
    next = [lost, noAnswer];
    await off(change("goal", goal(100), goal(200), { also: also(true) }));
    expect((await change("goal", goal(100), goal(300), { also: also(true) })).result).toBe("ok");
    expect([has("goal"), has("qr").logo]).toEqual([goal(300), true]);
    expect(sent().at(-1)).toMatchObject({ kind: "goal", set: goal(300) });
  });

  it("an item's Save: the same field that goes with it is his last words too", async () => {
    await ready("reminders");
    const also = (amount: number): Op[] => [{ op: "set", kind: "goal", id: "main", was: { amount: 100 }, set: { amount } }];
    const id = tempId();
    const value = { name: "Mine", amount: 2, unit: 1 as const, channel: 0 as const, discount: 0, active: true };
    next = [lost, noAnswer];
    await off(addItem("reminders", id, value, { also: also(5) }));
    expect((await addItem("reminders", id, { ...value, name: "Better" }, { also: also(6) })).result).toBe("ok");
    expect(has("reminders").map((r) => r.name)).toEqual(["Better", "R1", "R2", "R3"]);
    expect(has("goal")).toEqual(goal(6));
  });

  it("an op that says itself what he saw is made again on what the lost one did", async () => {
    const link = (slug: string) => sendOnLast("setup", "link", (did) => linkOp((did.at(-1)?.slug as string) ?? "", slug));
    next = [lost, noAnswer];
    await off(link("olive"));
    expect((await link("green")).result).toBe("ok");
    expect(has("setup").slug).toBe("green");
    next = [noAnswer, noAnswer];
    await off(sendOnLast("setup", "link", () => linkOp("green", "red")));
    calls = [];
    expect((await sendOnLast("setup", "link", () => linkOp("green", "red"))).result).toBe("ok");
    expect(sent()).toHaveLength(1);
  });
});

it("an answer from an earlier press: every kind it changed is read again, not only the one he named", async () => {
  const l = open("reminders");
  const g = open("goal");
  await settle();
  (OPS as Record<string, unknown>).reminders = { empty: { read: (v) => v as Op, run: async (held) => (held.setRows("reminders", []), held.setValue("goal", goal(9))) } satisfies OpRule };
  const empty = { op: "empty", kind: "reminders", id: "many" } as Op;
  next = [lost, noAnswer];
  expect((await send([empty])).result).toBe("offline");
  /* (an answer that does not carry the values: a design's never does) */
  next = [async (c) => {
    const { values: _v, items: _i, ...said } = (await (await serve(c)).json()) as Record<string, unknown>;
    return json(200, said);
  }];
  expect((await send([empty])).result).toBe("ok");
  expect([l().value, g().value]).toEqual([[], goal(9)]);
  Reflect.deleteProperty(OPS, "reminders");
});

it("pressed again, put back on another device meanwhile, and what is there now can't be read: not said to be kept", async () => {
  const g = open("goal");
  await settle();
  next = [lost, noAnswer];
  await change("goal", goal(100), goal(200));
  elsewhere("goal", goal(100));
  next = [serve, noAnswer];
  expect(await change("goal", goal(100), goal(200))).toEqual({ result: "offline" });
  expect(g().value).toEqual(goal(100));
  expect(await change("goal", goal(100), goal(200))).toEqual(KEPT);
  expect([has("goal"), g().value]).toEqual([goal(200), goal(200)]);
});

/* Its answer lost twice: what he saves next is built on what that one did, when it was done */
describe("a Save after one that had no answer", () => {
  const off = async (job: Promise<unknown>) => expect(await job).toEqual({ result: "offline" });
  beforeEach(async () => void (await ready("reminders")));

  it("the same words are the same request, and when they were undone elsewhere since, a new change", async () => {
    next = [lost, noAnswer];
    await off(setItem("reminders", one, { ...one, active: false }));
    expect((await setItem("reminders", one, { ...one, active: false })).result).toBe("ok");
    expect([new Set(posts().map((c) => c.key)).size, server.rev]).toEqual([1, 2]);

    next = [lost, noAnswer];
    await off(setItem("reminders", two, { ...two, active: false }));
    elsewhere("reminders", REMINDERS);
    await reload(["reminders"]);
    calls = [];
    expect((await setItem("reminders", two, { ...two, active: false })).result).toBe("ok");
    expect(new Set(posts().map((c) => c.key)).size).toBe(2);
    expect(has("reminders")[1].active).toBe(false);
  });

  it.each([["it was done", lost], ["it was not", noAnswer]])("other words, and %s: his last words are what is kept", async (_, how) => {
    next = [how, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second", active: false }));
    calls = [];
    const r = await setItem("reminders", one, { ...one, name: "Third" });
    expect(r.result).toBe("ok");
    expect(sent()).toMatchObject([{ set: { name: "Second", active: false } }, { was: { name: "Second", active: false }, set: { name: "Third", active: true } }]);
    expect(has("reminders")[0]).toEqual({ ...one, name: "Third" });
    expect(kindNow("reminders")).toEqual(has("reminders"));
  });

  it("done, and its answer had no room for the item: his last words go on the item as it is read again", async () => {
    next = [lost, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second", active: false }));
    next = [async (c) => {
      const { items: _, ...said } = (await (await serve(c)).json()) as Record<string, unknown>;
      return json(200, said);
    }];
    expect((await setItem("reminders", one, { ...one, name: "Third" })).result).toBe("ok");
    expect(has("reminders")[0]).toEqual({ ...one, name: "Third" });
  });

  it("put back as he saw it: the lost one is undone", async () => {
    next = [lost, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second" }));
    expect((await setItem("reminders", one, one)).result).toBe("ok");
    expect(has("reminders")).toEqual(REMINDERS);
    /* and nothing is left of it */
    calls = [];
    expect(await setItem("reminders", one, one)).toEqual(KEPT);
    expect(calls).toEqual([]);
  });

  it("still no answer: nothing of his new words is sent, and the first is still known", async () => {
    next = [lost, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second" }));
    next = [noAnswer, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Third" }));
    expect(new Set(sent().map((o) => (o.set as Reminder).name))).toEqual(new Set(["Second"]));
    expect((await setItem("reminders", one, { ...one, name: "Third" })).result).toBe("ok");
    expect(has("reminders")[0].name).toBe("Third");
  });

  it("the lost one refused: his words go as he typed them", async () => {
    next = [noAnswer, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second", active: false }));
    elsewhere("reminders", [{ ...one, active: true, name: "Theirs" }, two, three]);
    next = [];
    const r = await setItem("reminders", one, { ...one, discount: 5 });
    expect(r.result).toBe("ok");
    expect(has("reminders")[0]).toEqual({ ...one, name: "Theirs", discount: 5 });
  });

  it("another change of the item lets it go, and nothing is ever sent without a press", async () => {
    next = [noAnswer, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second" }));
    calls = [];
    win.dispatchEvent(new Event("online"));
    await settle();
    expect(posts()).toEqual([]);
    expect((await removeItem("reminders", 1)).result).toBe("ok");
    expect((await restoreItem("reminders", 1)).result).toBe("ok");
    calls = [];
    expect((await setItem("reminders", one, { ...one, name: "Third" })).result).toBe("ok");
    expect(sent()).toHaveLength(1);
  });

  it("a list with its own way to put them on top is asked", async () => {
    const rule = LISTS.reminders as ListRule<Reminder>;
    rule.onTop = vi.fn(() => ({ was: { discount: 0 }, set: { discount: 9 } }));
    next = [lost, noAnswer];
    await off(setItem("reminders", one, { ...one, name: "Second" }));
    const now = { ...one, name: "Third" };
    expect((await setItem("reminders", one, now, { more: 5 })).result).toBe("ok");
    expect(rule.onTop).toHaveBeenCalledWith({ was: { name: "R1" }, set: { name: "Second" } }, { ...one, name: "Second" }, one, now, 5);
    delete rule.onTop;
    expect(has("reminders")[0]).toEqual({ ...one, name: "Second", discount: 9 });
  });

  describe("a new item", () => {
    const value = { name: "Mine", amount: 2, unit: 1 as const, channel: 0 as const, discount: 0, active: true };
    const mine = () => has("reminders").filter((x) => x.name !== "R1" && x.name !== "R2" && x.name !== "R3");

    it.each([["it was done", lost], ["it was not", noAnswer]])("the same words, and %s: one is made", async (_, how) => {
      const id = tempId();
      next = [how, noAnswer];
      await off(addItem("reminders", id, value));
      expect(await addItem("reminders", id, value)).toMatchObject({ result: "ok", items: { reminders: [{ id: "4", value: { ...value, id: 4 } }] } });
      expect(mine()).toEqual([{ ...value, id: 4 }]);
      expect(new Set(posts().map((c) => c.key)).size).toBe(1);
      expect(kindNow("reminders")).toEqual(has("reminders"));
    });

    it("other words: one is made, with his last words", async () => {
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      const r = await addItem("reminders", id, { ...value, name: "Better", amount: 3 });
      expect(r).toMatchObject({ result: "ok", items: { reminders: [{ id: "4", value: { name: "Better", amount: 3 } }] } });
      expect(mine()).toEqual([{ ...value, id: 4, name: "Better", amount: 3 }]);
    });

    it("made, then his new words refused: still one, with the words he sends next", async () => {
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      /* (the lost one, what is there now, and his new words) */
      next = [serve, serve, () => json(409, { result: "off" })];
      expect(await addItem("reminders", id, { ...value, name: "Bad" })).toEqual({ result: "refused", code: "off" });
      expect((await addItem("reminders", id, { ...value, name: "Good" })).result).toBe("ok");
      expect(mine()).toEqual([{ ...value, id: 4, name: "Good" }]);
    });

    it("made, and changed elsewhere since: said, and his next words are put on it, not made again", async () => {
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      elsewhere("reminders", has("reminders").map((r) => (r.id === 4 ? { ...r, name: "Theirs" } : r)));
      expect((await addItem("reminders", id, { ...value, name: "Better" })).result).toBe("changed");
      expect((await addItem("reminders", id, { ...value, name: "Better" })).result).toBe("ok");
      expect(mine()).toEqual([{ ...value, id: 4, name: "Better" }]);
    });

    it("made, then a change of it lost and refused as changed elsewhere: still one", async () => {
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      next = [serve, serve, noAnswer, noAnswer];
      await off(addItem("reminders", id, { ...value, name: "B" }));
      elsewhere("reminders", has("reminders").map((r) => (r.id === 4 ? { ...r, name: "Theirs" } : r)));
      expect((await addItem("reminders", id, { ...value, name: "C" })).result).toBe("changed");
      expect(mine().map((r) => r.name)).toEqual(["Theirs"]);
      expect((await addItem("reminders", id, { ...value, name: "C" })).result).toBe("ok");
      expect(mine().map((r) => r.name)).toEqual(["C"]);
    });

    it("made, and what goes with his next words was changed elsewhere: still one", async () => {
      await ready("goal");
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      const also = (was: number): Op[] => [{ op: "set", kind: "goal", id: "main", was: { amount: was }, set: { amount: 5 } }];
      elsewhere("goal", goal(700));
      expect((await addItem("reminders", id, { ...value, name: "B" }, { also: also(100) })).result).toBe("changed");
      expect((await addItem("reminders", id, { ...value, name: "B" }, { also: also(700) })).result).toBe("ok");
      expect(mine()).toEqual([{ ...value, id: 4, name: "B" }]);
      expect(has("goal")).toEqual(goal(5));
    });

    it("told to slow down after its answer got lost: it may be made, so the same request goes next", async () => {
      const id = tempId();
      next = [lost, () => json(429, { result: "slow-down" })];
      expect(await addItem("reminders", id, value)).toEqual({ result: "failed" });
      next = [() => new Response("<html>", { status: 403 })];
      expect(await addItem("reminders", id, value)).toEqual({ result: "failed" });
      expect((await addItem("reminders", id, value)).result).toBe("ok");
      expect(mine()).toHaveLength(1);
      expect(new Set(posts().map((c) => c.key)).size).toBe(1);
    });

    it("an old answer is never asked for anew: it would be made twice", async () => {
      const id = tempId();
      next = [lost, noAnswer];
      await off(addItem("reminders", id, value));
      elsewhere("goal", goal(7));
      await reload();
      expect((await addItem("reminders", id, value)).result).toBe("ok");
      expect(mine()).toHaveLength(1);
      expect(new Set(posts().map((c) => c.key)).size).toBe(1);
    });

    it("its Undo takes it off only while it is as he left it", async () => {
      const r = await addItem("reminders", tempId(), value);
      const made = (r.result === "ok" && r.items?.reminders?.[0].value) as Reminder;
      expect(made).toEqual({ ...value, id: 4 });
      await setItem("reminders", made, { ...made, name: "b" });
      expect((await removeItem("reminders", 4, made)).result).toBe("changed");
      expect((await removeItem("reminders", 4, { ...made, name: "b" })).result).toBe("ok");
      expect((await removeItem("reminders", 4, made)).result).toBe("ok");
    });
  });
});
