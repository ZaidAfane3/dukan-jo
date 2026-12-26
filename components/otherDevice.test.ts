/* This browser's account was signed in on another device (accounts.ts leaveForSignIn): the tab goes to the sign-in page,
   which says why (OtherDeviceScreen.tsx) and leads back; his unsent work stays here. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const EMAIL = "sara@example.test";
/* what he wrote and did not send: his unsent work and his ticket drafts */
const MINE = [`bastah-unsent:${EMAIL}`, `bastah-ticket-drafts:${EMAIL}`];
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
let me: [number, object];
let went: string[];
let calls: string[];
let local: FakeStorage;
const settle = () => new Promise((r) => setTimeout(r, 20));

/* a tab of this browser, opened on `at` */
async function tab(at = "/orders?tab=new", session = new FakeStorage()) {
  vi.resetModules();
  const u = new URL(at, "https://x.test");
  const win = Object.assign(new EventTarget(), {
    localStorage: local,
    sessionStorage: session,
    location: { pathname: u.pathname, search: u.search, hash: "", href: u.href, replace: (x: string) => void went.push(x), reload: () => void went.push("reload") },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined,
  });
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("navigator", { cookieEnabled: false });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "en" } }));
  (await import("./demoSandbox")).installAccounts();
  const accounts = { ...(await import("./accounts")), ...(await import("./accountMarks")) };
  return { win, session, accounts, note: () => session.getItem(accounts.SIGNED_OUT_NOTE) };
}
beforeEach(() => {
  went = [];
  calls = [];
  local = new FakeStorage();
  local.setItem("bastah-account", EMAIL);
  MINE.forEach((k) => local.setItem(k, "his words"));
  local.setItem(`acct:${EMAIL}:seen-products`, "a copy of an older page");
  me = [401, { result: "other-device" }];
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string }) => {
    calls.push(`${o?.method ?? "GET"} ${path}`);
    return path === "/api/auth/me" ? new Response(JSON.stringify(me[1]), { status: me[0] }) : new Response(JSON.stringify({ result: "other-device" }), { status: 401 });
  });
});

describe("signed in on another device", () => {
  it("a page opened: sign in, back to the same page, with the reason; his unsent work and ticket drafts stay, and nothing is sent", async () => {
    const t = await tab();
    await t.accounts.syncOnOpen();
    expect(went).toEqual([`/signup?tab=login&next=${encodeURIComponent("/orders?tab=new")}`]);
    expect(t.note()).toBe(t.accounts.SIGNED_OUT_OTHER_DEVICE);
    expect(local.getItem("bastah-account")).toBeNull();
    expect([...local.kept.keys()].filter((k) => k.includes(EMAIL))).toEqual(MINE);
    expect(calls.filter((c) => !c.startsWith("GET"))).toEqual([]);
  });

  it("a session that just ended is not said to be another device's", async () => {
    me = [401, { result: "none" }];
    const t = await tab();
    await t.accounts.syncOnOpen();
    expect(t.note()).toBe("1");
  });

  it("an open page's own change refused: it is said at once", async () => {
    me = [200, { result: "ok", account: { email: EMAIL, name: "S", phone: "" } }];
    const t = await tab();
    await t.accounts.syncOnOpen().catch(() => undefined);
    went = [];
    me = [401, { result: "other-device" }];
    const { sendChange } = await import("./sendChange");
    await sendChange("/api/orders/1", "PATCH", { status: "delivered" });
    await settle();
    expect(went).toHaveLength(1);
    expect(t.note()).toBe(t.accounts.SIGNED_OUT_OTHER_DEVICE);
  });

  it("another tab, or one opened later, gives the same reason; a sign-in here ends it", async () => {
    const first = await tab();
    await first.accounts.syncOnOpen();
    const later = await tab("/products");
    await later.accounts.syncOnOpen();
    expect(later.note()).toBe(later.accounts.SIGNED_OUT_OTHER_DEVICE);
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ result: "ok", account: { email: EMAIL, name: "S", phone: "" } }), { status: 200 }));
    expect(await later.accounts.logIn(EMAIL, "x")).toBe("ok");
    expect([...local.kept.keys()].filter((k) => k.includes("other-device"))).toEqual([]);
  });
});
