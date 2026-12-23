/* A save the server refuses for good while this browser keeps the copy (too big, not valid): pressing Save again with
   nothing changed sends that copy again. It used to say "Saved" with nothing sent, as writing the same copy is no change
   (demoSandbox.ts). A page writing it again on its own sends nothing. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/orders/invoices") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

let status = 413;
const sent: Record<string, string>[] = [];
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  if (url !== "/api/store") return new Response("{}", { status: 200 });
  sent.push((JSON.parse(o?.body ?? "{}") as { set: Record<string, string> }).set);
  return new Response(JSON.stringify({ result: status === 200 ? "ok" : "too-big" }), { status });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { sendNow } = await import("./serverSync");
installAccounts();
signInAs(ME);

describe("Save again after the server refused it", () => {
  beforeEach(() => {
    sent.length = 0;
  });
  it("sends the same copy again, and says saved only once the server kept it", async () => {
    localStorage.setItem("seen-invoice", "A");
    status = 413;
    expect(await sendNow()).toBe("refused");
    localStorage.setItem("seen-invoice", "A");
    expect(await sendNow()).toBe("refused");
    status = 200;
    localStorage.setItem("seen-invoice", "A");
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([{ "seen-invoice": "A" }, { "seen-invoice": "A" }, { "seen-invoice": "A" }]);
    /* kept now: the same copy again is no change */
    localStorage.setItem("seen-invoice", "A");
    expect(await sendNow()).toBe("ok");
    expect(sent).toHaveLength(3);
  });
  it("another form's Save does not send it when its page did not write it again", async () => {
    status = 413;
    localStorage.setItem("seen-invoice", "B");
    expect(await sendNow()).toBe("refused");
    status = 200;
    localStorage.setItem("seen-goal", "5");
    expect(await sendNow()).toBe("ok");
    expect(sent).toEqual([{ "seen-invoice": "B" }, { "seen-goal": "5" }]);
  });
  it("a page that writes it again when it hears of the refusal never loops", async () => {
    const again = () => localStorage.setItem("seen-invoice", "C");
    win.addEventListener("bastah-save-refused", again);
    status = 413;
    localStorage.setItem("seen-invoice", "C");
    expect(await sendNow()).toBe("refused");
    await new Promise((r) => setTimeout(r, 1_000));
    win.removeEventListener("bastah-save-refused", again);
    expect(sent).toHaveLength(1);
  });
});

describe("the forms saved with the account's data", () => {
  it.each(["Dashboard", "Delivery", "DiscountsPage", "InfoPages", "Invoices", "MyThemes", "Products", "designer/Designer"])("%s knows its last save was refused (useSendSave.ts)", (f) => {
    const code = readFileSync(path.join(__dirname, `${f}.tsx`), "utf8");
    expect(code).toContain("useSendSave()");
    expect(code).not.toContain('(await sendNow()) === "ok"');
  });
});
