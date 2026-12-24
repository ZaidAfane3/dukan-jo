/* His unsaved work goes to the draft by itself: 3 s after his last edit, at most every 6 s, never while it is held. And a
   change whose answer was lost never makes the next one look changed elsewhere. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* the hook, run by hand: what it remembers, and the effect of the last draw */
const react = vi.hoisted(() => ({ refs: [] as { current: unknown }[], at: 0, stop: null as null | (() => void), was: [] as unknown[] }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useRef: (v: unknown) => (react.refs[react.at] ??= { current: v }) && react.refs[react.at++],
  useEffect: (f: () => (() => void) | undefined, on: unknown[]) => {
    if (react.was.length && on.every((x, i) => x === react.was[i])) return;
    react.stop?.();
    react.was = on;
    react.stop = f() ?? null;
  },
}));
const hook = await import("./workDraft");
const { runDesignOp } = await import("../store/design");
const { readKind } = await import("../store/kinds");
const { defaultConfig } = await import("../storefront/config");
const { designFrom } = await import("../storefront/designFrom");
import type { DesignOp, DesignValues } from "../store/design";
import type { Outcome } from "../store/backend";

const kept: (string | null)[] = [];
let held = false;
let now: string | null = null;
const draw = (work: string | null) => {
  react.at = 0;
  now = work;
  return hook.useWorkDraft(work, () => held, async () => void kept.push(now));
};
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(react, { refs: [], stop: null, was: [] });
  kept.length = 0;
  held = false;
});
afterEach(() => vi.useRealTimers());

describe("his unsaved work", () => {
  it("is kept 3 s after his last edit, once", () => {
    draw("a");
    vi.advanceTimersByTime(2_000);
    draw("b");
    vi.advanceTimersByTime(2_900);
    expect(kept).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(kept).toEqual(["b"]);
    draw("b");
    vi.advanceTimersByTime(20_000);
    expect(kept).toEqual(["b"]);
  });
  it("typing without a stop: 6 s after the first edit not kept", () => {
    for (let i = 0; i < 13; i++) {
      draw(`w${i}`);
      vi.advanceTimersByTime(1_000);
    }
    expect(kept.length).toBe(2);
  });
  it("waits while a picture is cut or a Save is on its way; a Save that kept it all leaves nothing to keep", () => {
    held = true;
    draw("a");
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
    draw(null);
    held = false;
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
  });
  it("work handed over to another tab, or left with it kept, is never dropped after it; changes he took back are", () => {
    const work = (dirty: boolean, text: string, left: boolean) => draw(hook.workToKeep(dirty, text, left));
    work(true, "a", false);
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a"]);
    /* typed on, then handed over before that was sent: kept in this browser, and it counts as saved here */
    work(true, "b", false).isKept("b");
    work(false, "b", true);
    vi.advanceTimersByTime(20_000);
    expect(kept).toEqual(["a"]);
    /* a picture in it got its address meanwhile */
    work(false, "b with it", true).isKept("b with it");
    vi.advanceTimersByTime(20_000);
    expect(kept).toEqual(["a"]);
    /* the tab goes on: his next work is kept, and back at the work handed over that is kept again */
    work(true, "c", true);
    vi.advanceTimersByTime(3_100);
    work(false, "b", true);
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a", "c", "b"]);
    /* nothing was handed over: taken back is dropped */
    work(false, "saved", false);
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a", "c", "b", ""]);
  });
  it("what the page opened on is kept already", () => {
    react.at = 0;
    hook.useWorkDraft(null, () => held, async () => void kept.push("x")).isKept("a");
    draw("a");
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
  });
});

describe("a change whose answer never came", () => {
  /* the store: each change as the server does it, by the versions it names */
  let store: DesignValues;
  let v: { design: string; draft: string };
  let lose = 0;
  let how: "offline" | "failed" = "offline";
  let sent: string[] = [];
  const named = (name: string) => designFrom({ ...defaultConfig, footer: { ...defaultConfig.footer, about: { en: name, ar: name } } });
  const nameOf = (c?: { footer: { about: { en: string } } } | null) => c?.footer.about.en;
  const serve = (op: DesignOp): Outcome => {
    const r = runDesignOp(store, op, { now: 1, known: () => true, owns: () => true, v: { ...v, themes: "" } });
    if ("no" in r) return r.no === "changed" ? { result: "changed" } : { result: "refused", code: r.no };
    store = { ...store, ...r.next };
    for (const k of ["design", "draft"] as const) if (r.next[k]) v = { ...v, [k]: `${v[k]}+` };
    return { result: "ok", data: {} };
  };
  const said = (op: DesignOp) => `${op.op} ${"config" in op ? nameOf(op.config as never) : "body" in op ? nameOf(op.body.config) : ""}`.trim();
  /* the designer: what it works on is from the last answer it had */
  let from = { design: "", draft: "" };
  let next: ReturnType<typeof hook.inTurn>;
  const onNewest = () => void (from = { ...v });
  const change = async (make: () => DesignOp) => {
    const r = await next(make, onNewest);
    if (r.result === "ok") onNewest();
    return r.result;
  };
  const work = (name: string) => change(() => ({ op: "work", kind: "draft", id: "work", v: from.draft, on: from.design, body: { config: named(name) } }));
  const save = (name: string) => change(() => ({ op: "publish", kind: "design", id: "main", v: store.design.config ? from.design : from.draft, config: named(name) }));
  beforeEach(() => {
    store = Object.fromEntries((["design", "draft", "themes", "setup", "pause", "pages"] as const).map((k) => [k, readKind(k, null)])) as unknown as DesignValues;
    v = { design: "", draft: "d" };
    lose = 0;
    how = "offline";
    sent = [];
    onNewest();
    next = hook.inTurn(async (op) => {
      sent.push(said(op));
      const r = serve(op);
      return lose-- > 0 ? { result: how } : r;
    });
  });

  it("his next work is kept, and so is the first Save of a store not live yet", async () => {
    lose = 1;
    expect([await work("one"), await work("two")]).toEqual(["offline", "ok"]);
    expect(nameOf(store.draft.work?.config)).toBe("two");
    lose = 1;
    expect([await work("three"), await save("four")]).toEqual(["offline", "ok"]);
    expect(nameOf(store.design.config)).toBe("four");
  });
  it("changed elsewhere since: refused all the same", async () => {
    lose = 1;
    await work("one");
    serve({ op: "work", kind: "draft", id: "work", v: v.draft, on: v.design, body: { config: named("theirs") } });
    expect([await work("two"), nameOf(store.draft.work?.config)]).toEqual(["changed", "theirs"]);
  });
  it("a Save goes again only with his next press, never with the work kept by itself", async () => {
    lose = 1;
    expect([await save("one"), await work("two")]).toEqual(["offline", "offline"]);
    expect(sent).toEqual(["publish one"]);
    expect([await save("three"), nameOf(store.design.config)]).toEqual(["ok", "three"]);
    expect(sent).toEqual(["publish one", "publish one", "publish three"]);
  });
  it("the server's own error as it goes again: the next Save waits too, and is kept when all is well", async () => {
    await save("open");
    how = "failed";
    lose = 2;
    expect([await save("one"), await save("two")]).toEqual(["failed", "failed"]);
    expect(sent).toEqual(["publish open", "publish one", "publish one"]);
    expect([await save("two"), nameOf(store.design.config)]).toEqual(["ok", "two"]);
  });
  it("a Save with no answer stays owed, also when his work is taken back, until one is answered", async () => {
    await save("open");
    lose = 1;
    await save("one");
    expect(next.owed()).toBe(true);
    await change(() => ({ op: "drop", kind: "draft", id: "work" }));
    expect(next.owed()).toBe(true);
    /* he saves what he took it back to */
    expect([await save("open"), nameOf(store.design.config), next.owed()]).toEqual(["ok", "open", false]);
    lose = 1;
    await work("three");
    expect(next.owed()).toBe(false);
  });
  it("still no answer: nothing newer is sent before it, and his work taken back goes at once", async () => {
    lose = 2;
    await work("one");
    expect(await work("two")).toBe("offline");
    expect(sent).toEqual(["work one", "work one"]);
    expect(await change(() => ({ op: "drop", kind: "draft", id: "work" }))).toBe("ok");
    expect([await work("three"), sent.slice(2)]).toEqual(["ok", ["drop", "work three"]]);
  });
});
