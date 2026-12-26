/* What this tab may send, and the browser's own keys when the account's email changes (session.ts) */
import { beforeEach, describe, expect, it, vi } from "vitest";

class FakeStorage {
  kept = new Map<string, string>();
  room = Infinity;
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
    if (k.length + v.length > this.room) throw new Error("no room");
    this.kept.set(k, v);
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
let local: FakeStorage;
let tab: FakeStorage;
let s: typeof import("./session");
beforeEach(async () => {
  vi.resetModules();
  [local, tab] = [new FakeStorage(), new FakeStorage()];
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tab, location: { pathname: "/dashboard" } }));
  s = await import("./session");
});

const signIn = async () => (await import("./demoSandbox")).signInAs("a@x.com");

it("a lost session stops this tab until someone signs in; an inactive tab may not send either way", async () => {
  await signIn();
  const lost = vi.fn();
  s.whenSignedOut(lost);
  expect([s.maySend(), s.leaveUnasked()]).toEqual([true, false]);
  s.lostSession();
  expect(lost).toHaveBeenCalledTimes(1);
  expect([s.stopped(), s.maySend(), s.leaveUnasked()]).toEqual([true, false, true]);
  s.sendAgain();
  expect([s.maySend(), s.leaveUnasked()]).toEqual([true, false]);
  s.gateChanges(() => false);
  expect([s.stopped(), s.maySend()]).toEqual([false, false]);
});

it("while the email changes nothing goes; its end never lets a tab send whose session was lost meanwhile", async () => {
  await signIn();
  const [resume, again] = [s.pauseSending(), s.pauseSending()];
  expect([s.stopped(), s.maySend(), s.leaveUnasked()]).toEqual([true, false, false]);
  resume();
  resume();
  expect(s.maySend()).toBe(false);
  s.whenSignedOut(() => {});
  s.lostSession();
  again();
  expect(s.maySend()).toBe(false);
  s.sendAgain();
  expect(s.maySend()).toBe(true);
});

describe("the account's new email", () => {
  const [OLD, NEW] = ["a@x.com", "a-longer-name@x.com"];

  it("his ticket drafts, unsent work and the rest kept beside the account follow, another account's stay", () => {
    const names = ["bastah-ticket-drafts:", "bastah-2fa-first-seen:", "bastah-tab-message:", "bastah-heard-done:", "bastah-open-greeted:", "bastah-ribbon-cut:", "bastah-unsent:"];
    names.forEach((n) => local.setItem(n + OLD, n));
    local.setItem("bastah-unsent:b@x.com", "B");
    expect(s.renameKept(OLD, NEW)).toBe(true);
    expect(Object.fromEntries(local.kept)).toEqual({ ...Object.fromEntries(names.map((n) => [n + NEW, n])), "bastah-unsent:b@x.com": "B" });
  });

  it("a send held for Undo names him by it inside too", () => {
    tab.setItem(`seen-reply-draft-12:${OLD}`, JSON.stringify({ text: "Hi", owner: OLD }));
    tab.setItem(`seen-other:${OLD}`, "x");
    s.renameKept(OLD, NEW);
    expect([...tab.kept]).toEqual([[`seen-other:${OLD}`, "x"], [`seen-reply-draft-12:${NEW}`, JSON.stringify({ text: "Hi", owner: NEW })]]);
  });

  it("one with no room under the longer name stays as it was, and never stops the others", () => {
    local.setItem(`bastah-ticket-drafts:${OLD}`, "x".repeat(60));
    local.setItem(`bastah-unsent:${OLD}`, "design");
    local.room = `bastah-ticket-drafts:${OLD}`.length + 60;
    expect(s.renameKept(OLD, NEW)).toBe(false);
    expect([...local.kept.keys()].sort()).toEqual([`bastah-ticket-drafts:${OLD}`, `bastah-unsent:${NEW}`]);
  });
});
