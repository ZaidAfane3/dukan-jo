/* A button on screen does what it says or says why not, and a change that waits for its toast (a courier proof held back)
   ends exactly once: undone, or final (review of PR #52, 23 Dec 2026). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls: { path: string; body: unknown }[] = [];
let reply: (path: string, body: unknown) => { status: number; data: Record<string, unknown> } | null = () => null;
vi.mock("./merchantApi", () => ({
  onServer: () => true,
  merchantCall: async (path: string, _m: string, body?: unknown) => {
    calls.push({ path, body });
    return reply(path, body);
  },
}));

type Undo = typeof import("./undo");
let u: Undo;
let account: typeof import("./accountChange");
/* the shared state is read as a page reads it */
const offer = (o: Partial<Parameters<Undo["offerUndo"]>[0]> = {}) => {
  const undo = vi.fn(o.undo ?? (() => true));
  const onSettle = vi.fn();
  return { undo, onSettle, id: u.offerUndo({ label: () => "x", scope: "a", ...o, undo, onSettle: "onSettle" in o ? undefined : onSettle }) };
};
const later = <T,>() => {
  let done!: (v: T) => void;
  return { wait: new Promise<T>((r) => (done = r)), done: (v: T) => done(v) };
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  calls.length = 0;
  u = await import("./undo");
  account = await import("./accountChange");
}, 60_000);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Undo button", () => {
  it("works as long as its toast shows, minutes after the change", async () => {
    const a = offer();
    vi.advanceTimersByTime(10 * 60_000);
    expect(u.canUndo()).toBe(true);
    expect(await u.runUndo(a.id)).toBe(true);
    expect(a.undo).toHaveBeenCalledTimes(1);
    expect(a.onSettle).not.toHaveBeenCalled();
    expect(u.undoShowing(a.id)).toBe(false);
  });
  it("pressed while another undo runs, waits for it and then runs; the newer toast is not closed by the first", async () => {
    const slow = later<boolean>();
    const a = offer({ undo: () => slow.wait });
    const first = u.runUndo(a.id);
    const b = offer();
    const second = u.runUndo(b.id);
    expect(b.undo).not.toHaveBeenCalled();
    expect(u.undoShowing(b.id)).toBe(true);
    slow.done(true);
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(b.undo).toHaveBeenCalledTimes(1);
    expect(a.onSettle).not.toHaveBeenCalled();
    expect(b.onSettle).not.toHaveBeenCalled();
  });
  it("a newer toast not pressed stays when an older undo ends, and settles later", async () => {
    const slow = later<boolean>();
    const a = offer({ undo: () => slow.wait });
    const first = u.runUndo(a.id);
    const b = offer();
    slow.done(true);
    await first;
    expect(u.undoShowing(b.id)).toBe(true);
    u.hideUndo(b.id);
    expect(b.onSettle).toHaveBeenCalledTimes(1);
  });
  it("goes, with its 'Saved', when the server refused what that press saved; the undos of other changes stay", async () => {
    const older = offer({ onSettle: undefined });
    vi.advanceTimersByTime(5000);
    const pressed = Date.now();
    const refused = offer({ onSettle: undefined });
    vi.advanceTimersByTime(1500);
    u.changeRefused(pressed);
    expect(u.undoShowing(refused.id)).toBe(false);
    expect(await u.runUndo()).toBe(true);
    expect([older.undo.mock.calls.length, refused.undo.mock.calls.length]).toEqual([1, 0]);
    /* one offered while that save was on its way is of another change */
    const at = Date.now();
    vi.advanceTimersByTime(1000);
    const later1 = offer({ onSettle: undefined });
    u.changeRefused(at);
    expect(u.undoShowing(later1.id)).toBe(true);
  });
  it("pressed twice, undoes once", async () => {
    const a = offer();
    const both = [u.runUndo(a.id), u.runUndo(a.id)];
    expect(await Promise.all(both)).toEqual([true, true]);
    expect(await u.runUndo(a.id)).toBe(true);
    expect(a.undo).toHaveBeenCalledTimes(1);
  });
});

describe("a change that waits for its toast ends once", () => {
  it("time over: final, and Ctrl+Z can't undo it any more; one that waits for nothing still can", async () => {
    const a = offer();
    u.hideUndo(a.id);
    u.hideUndo(a.id);
    u.dropAllUndos();
    expect(a.onSettle).toHaveBeenCalledTimes(1);
    expect(u.canUndo()).toBe(false);
    expect(await u.runUndo(a.id)).toBe(false);
    expect(a.undo).not.toHaveBeenCalled();
    const b = offer({ onSettle: undefined });
    u.hideUndo(b.id);
    expect(await u.runUndo()).toBe(true);
  });
  it("could not undo: final, once", async () => {
    const a = offer({ undo: () => false });
    await u.runUndo(a.id);
    u.dropAllUndos();
    expect(a.onSettle).toHaveBeenCalledTimes(1);
  });
  it("no connection: the button stays and can be pressed again", async () => {
    let up = false;
    const a = offer({ undo: () => (up ? true : ("offline" as const)) });
    expect(await u.runUndo(a.id)).toBe(false);
    expect(u.undoShowing(a.id)).toBe(true);
    expect(a.onSettle).not.toHaveBeenCalled();
    up = true;
    expect(await u.runUndo(a.id)).toBe(true);
    expect(a.onSettle).not.toHaveBeenCalled();
  });
  it("no connection, and its toast went meanwhile: final, once", async () => {
    const slow = later<"offline">();
    const a = offer({ undo: () => slow.wait });
    const run = u.runUndo(a.id);
    u.hideUndo(a.id);
    expect(a.onSettle).not.toHaveBeenCalled();
    slow.done("offline");
    await run;
    expect(a.onSettle).toHaveBeenCalledTimes(1);
    expect(u.canUndo()).toBe(false);
  });
  it("no connection for one that waits for nothing: its toast shows again", async () => {
    const slow = later<"offline">();
    const a = offer({ undo: () => slow.wait, onSettle: undefined });
    const run = u.runUndo(a.id);
    u.hideUndo(a.id);
    slow.done("offline");
    await run;
    expect(u.undoShowing(a.id)).toBe(true);
  });
  it("its page closed while its undo waited its turn: not undone, final once", async () => {
    const slow = later<boolean>();
    const a = offer({ scope: "b", undo: () => slow.wait });
    const first = u.runUndo(a.id);
    const b = offer();
    const second = u.runUndo(b.id);
    u.dropUndos("a");
    slow.done(true);
    await first;
    expect(await second).toBe(false);
    expect(b.undo).not.toHaveBeenCalled();
    expect(b.onSettle).toHaveBeenCalledTimes(1);
  });
  it("signed out: final once, nothing left for the next account, and an undo still running ends quietly", async () => {
    const slow = later<boolean>();
    const a = offer({ undo: () => slow.wait });
    const run = u.runUndo(a.id);
    const b = offer();
    account.accountChanged();
    account.accountChanged();
    expect(b.onSettle).toHaveBeenCalledTimes(1);
    expect(u.canUndo()).toBe(false);
    slow.done(true);
    expect(await run).toBe(true);
    expect(a.onSettle).not.toHaveBeenCalled();
    await u.undosDone();
  });
});

describe("a proof held back for its Undo", () => {
  const start = async () => {
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("document", { hidden: false, addEventListener: () => {}, removeEventListener: () => {} });
    const { keepHeld } = await import("./partnerProofs");
    const { HOLD_MAX_MINUTES } = await import("./proofHold");
    const a = offer();
    keepHeld(a.id, ["1"], Date.now() - 10_000);
    return { a, over: HOLD_MAX_MINUTES * 60_000 - 10_000 };
  };
  it("the toast closes by the page's own clock when the server can't be asked", async () => {
    reply = () => null;
    const { a, over } = await start();
    await vi.advanceTimersByTimeAsync(over - 1_000);
    expect(u.undoShowing(a.id)).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(u.undoShowing(a.id)).toBe(false);
    expect(a.onSettle).toHaveBeenCalledTimes(1);
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(300_000);
    expect(calls.length).toBe(n);
  }, 60_000);
  it("the toast closes as soon as the server says it went", { timeout: 60_000 }, async () => {
    reply = () => ({ status: 200, data: { held: [], left: 0 } });
    const { a } = await start();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(u.undoShowing(a.id)).toBe(false);
    expect(a.onSettle).toHaveBeenCalledTimes(1);
  });
});
