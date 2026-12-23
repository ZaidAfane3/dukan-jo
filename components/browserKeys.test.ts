/* A signed-in merchant's browser-only keys (r1 PR #47): bastah-platform, bastah-track-seen-*, bastah-delivery-folds, ...
   are shared by the accounts of this browser like the dukkan- ones, never kept under "acct:<email>:" and never queued
   to be saved on the server (which would add store rows and the "Leave site?" question while one waits). */
import { describe, expect, it, vi } from "vitest";
import "./oldEngineKeys";

const sent: string[] = [];
vi.mock("./serverSync", async (orig) => ({ ...(await orig<typeof import("./serverSync")>()), queueSave: (k: string) => void sent.push(k), storageFull: () => {} }));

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
  clear() {
    this.kept.clear();
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage() });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, window: win });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

const { installAccounts, signInAs } = await import("./demoSandbox");
const { browserOnlyKey } = await import("./browserKeys");
installAccounts();

describe("browser-only keys while signed in", () => {
  it("bastah- keys are kept as they are and never sent; a store key still is", () => {
    signInAs(ME);
    sent.length = 0;
    for (const k of ["bastah-platform", "bastah-track-seen-1042", "bastah-delivery-folds"]) {
      localStorage.setItem(k, '{"x":1}');
      expect(local.kept.has(k)).toBe(true);
      expect(local.kept.has(`acct:${ME}:${k}`)).toBe(false);
      expect(localStorage.getItem(k)).toBe('{"x":1}');
    }
    expect(sent).toEqual([]);
    localStorage.setItem("seen-example-list", "[]");
    expect(local.kept.has(`acct:${ME}:seen-example-list`)).toBe(true);
    expect(sent).toEqual(["seen-example-list"]);
  });

  it("the server's refusal and the browser's sharing go by the same rule", () => {
    expect(browserOnlyKey("bastah-platform")).toBe(true);
    expect(browserOnlyKey("dukkan-outbox:a@x.com")).toBe(true);
    expect(browserOnlyKey("saad-copy")).toBe(true);
    expect(browserOnlyKey("seen-example-list")).toBe(false);
  });
});
