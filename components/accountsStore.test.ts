/* The session ends or changes while a tab stays open (accounts.ts), and what that tab may still save: signing in, or going
   on without an account, loads no page, so nothing left from the session before may hold the next change back. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guestStore } from "./guestFixture";

const ME = { email: "sara@example.test", name: "Sara", phone: "+962790001111" };
const OMAR = { email: "omar@example.test", name: "Omar", phone: "+962790002222" };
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
let local: FakeStorage;
let session: string | null;
let gone: boolean;
let changed: string[];
let went: string[];
const settle = () => new Promise((r) => setTimeout(r, 20));

/* `tabs`: what this tab kept, when it is loaded again */
async function tab(path: string, tabs = new FakeStorage()) {
  vi.resetModules();
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", tabs);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tabs, location: { pathname: path, search: "", hash: "", protocol: "https:", replace: (x: string) => void went.push(x), reload: () => void went.push("reload") }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined }));
  vi.stubGlobal("navigator", { cookieEnabled: false });
  /* a tab of the test before never hears of this one's changes */
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "en" } }));
  (await import("./demoSandbox")).installAccounts();
  const [marks, accounts, memory, sending, calls] = [await import("./accountMarks"), await import("./accounts"), await import("./store/memory"), await import("./session"), await import("./merchantApi")];
  await accounts.syncOnOpen();
  return { ...marks, ...accounts, ...memory, ...sending, ...calls };
}
beforeEach(() => {
  local = new FakeStorage();
  local.setItem("bastah-account", ME.email);
  [session, gone, changed, went] = [ME.email, false, [], []];
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string; body?: string; headers?: Record<string, string> }) => {
    const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
    const who = (id: string | null) => [ME, OMAR].find((a) => a.email === id) ?? { ...ME, email: id };
    if (gone) throw new TypeError("Failed to fetch");
    if (path === "/api/auth/login") return (session = JSON.parse(o?.body ?? "{}").id), json(200, { result: "ok", account: who(session) });
    if (path === "/api/auth/logout") return (session = null), json(200, { result: "ok" });
    if (!session) return json(401, { result: "none" });
    if (path === "/api/auth/me") return json(200, { result: "ok", account: who(session) });
    /* (server/auth.ts otherAccount) */
    const named = o?.headers?.["X-Dukkan-Account"];
    if (named && decodeURIComponent(named) !== session) return json(409, { result: "other-account" });
    if (path.startsWith("/api/store/change/")) {
      changed.push(o?.body ?? "");
      return json(200, { result: "ok", rev: 2, now: Date.now(), versions: { goal: { from: "", to: "b" } }, values: { goal: { amount: 5 } }, items: {} });
    }
    const of = new URLSearchParams(path.split("?")[1]).get("of")?.split(",") ?? [];
    return json(200, { result: "ok", rev: 1, data: {}, versions: {}, values: { ...(of.includes("goal") ? { goal: { amount: 0 } } : {}), ...(of.includes("products") ? { products: [] } : {}) }, same: [] });
  });
});
const press = (t: Awaited<ReturnType<typeof tab>>) => t.change("goal", { amount: 0 }, { amount: 5 });

describe("after the session ended with the page still open", () => {
  /* on the sign-in page itself nothing is loaded again */
  const ended = async () => {
    const t = await tab("/signup");
    session = null;
    await t.reload(["goal"]);
    await settle();
    expect(t.stopped()).toBe(true);
    expect(await press(t)).toEqual({ result: "refused" });
    expect([changed, went]).toEqual([[], []]);
    return t;
  };

  it("signed in again: the next change is sent", async () => {
    const t = await ended();
    expect(await t.logIn(ME.email, "x")).toBe("ok");
    expect((await press(t)).result).toBe("ok");
    expect(changed).toHaveLength(1);
  });

  it("without an account (the guest button logs out first): the next change is kept in this browser", async () => {
    const t = await ended();
    await t.logOut();
    t.sendAgain();
    expect((await press(t)).result).toBe("ok");
    expect([guestStore(() => local).get("seen-goal"), changed]).toEqual(["5", []]);
  });
});

describe("logging out", () => {
  it("the page still closing keeps nothing in this browser; the next sign-in, his or another's, saves again", async () => {
    const t = await tab("/dashboard");
    await t.ready("goal");
    for (const next of [ME, OMAR]) {
      await t.logOut();
      expect(await press(t)).toEqual({ result: "refused" });
      expect(guestStore(() => local).get("seen-goal")).toBeNull();
      expect(await t.logIn(next.email, "x")).toBe("ok");
      expect((await press(t)).result).toBe("ok");
    }
    expect(changed).toHaveLength(2);
  });

  it("a change on its way is waited for; one still going, or that had no answer, is asked about", async () => {
    const t = await tab("/dashboard");
    await t.ready("goal");
    const answer = vi.mocked(fetch);
    let letGo = () => {};
    const held = new Promise<void>((r) => (letGo = r));
    vi.stubGlobal("fetch", async (path: string, o?: object) => (path.startsWith("/api/store/change/") && (await held), answer(path, o)));
    const going = press(t);
    expect(await t.readyToLogOut(5)).toEqual({ saved: false, going: true, drafts: 0 });
    const ready = t.readyToLogOut();
    letGo();
    expect([await ready, (await going).result]).toEqual([{ saved: true, going: false, drafts: 0 }, "ok"]);
    gone = true;
    void t.change("goal", { amount: 5 }, { amount: 9 });
    expect(await t.readyToLogOut()).toEqual({ saved: false, going: false, drafts: 0 });
  });
});

describe("what a log out leaves, and waits for", () => {
  const order = (t: Awaited<ReturnType<typeof tab>>, status = "out") => t.merchantCall("/api/orders/18", "PATCH", { status, from: "processing" });

  it("an order's change on its way is waited for; one still going, or that had no answer, is asked about", async () => {
    const t = await tab("/orders");
    const answer = vi.mocked(fetch);
    let letGo = () => {};
    const held = new Promise<void>((r) => (letGo = r));
    vi.stubGlobal("fetch", async (path: string, o?: object) => (path.startsWith("/api/orders/") && (await held), answer(path, o)));
    void order(t);
    expect(await t.readyToLogOut(5)).toEqual({ saved: false, going: true, drafts: 0 });
    const ready = t.readyToLogOut();
    letGo();
    expect(await ready).toEqual({ saved: true, going: false, drafts: 0 });
    gone = true;
    void order(t, "delivered");
    expect(await t.readyToLogOut()).toEqual({ saved: false, going: false, drafts: 0 });
  });

  it("nothing of a change with no answer names him, or what it was of", async () => {
    const t = await tab("/orders");
    gone = true;
    await order(t);
    expect(local.getItem("bastah-sending")).toContain(ME.email);
    gone = false;
    await t.logOut();
    expect(local.getItem("bastah-sending")).not.toMatch(/sara|orders/);
  });

  it("another account signed in over it: the same, and what this browser knew of his store's opening", async () => {
    const t = await tab("/orders");
    gone = true;
    await order(t);
    gone = false;
    local.setItem(`bastah-open-greeted:${ME.email}`, "1");
    expect(await t.logIn(OMAR.email, "x")).toBe("ok");
    expect([...local.kept].filter((e) => e.join().includes("sara"))).toEqual([]);
  });

  it("a guest's own notes in this tab are not the next account's", async () => {
    local.removeItem("bastah-account");
    const t = await tab("/signup");
    sessionStorage.setItem("seen-notifications", '[{"kind":"taskDone"}]');
    expect(await t.logIn(ME.email, "x")).toBe("ok");
    expect(sessionStorage.getItem("seen-notifications")).toBeNull();
  });

  it("in the tour it ends the tour: the account signed in here stays so", async () => {
    const tabs = new FakeStorage();
    tabs.setItem("bastah-demo", "1");
    const t = await tab("/dashboard", tabs);
    await t.logOut();
    expect([local.getItem("bastah-account"), session, tabs.getItem("bastah-demo"), (window.location as { href?: string }).href]).toEqual([ME.email, ME.email, null, "/dashboard"]);
    /* a visitor with no account goes to the home page */
    local.removeItem("bastah-account");
    tabs.setItem("bastah-demo", "1");
    await (await tab("/dashboard", tabs)).logOut();
    expect((window.location as { href?: string }).href).toBe("/");
  });

  it("another account signed in in another tab: this one leaves with nothing of his in it, and says why there", async () => {
    const tabs = new FakeStorage();
    const t = await tab("/products", tabs);
    expect(tabs.getItem("seen-account-profile")).toContain("Sara");
    session = OMAR.email;
    local.setItem("bastah-account", OMAR.email);
    window.dispatchEvent(Object.assign(new Event("storage"), { key: "bastah-account", storageArea: local }));
    await settle();
    expect(went).toHaveLength(1);
    expect([tabs.getItem("seen-account-profile"), tabs.getItem(t.SIGNED_OUT_NOTE), local.getItem("bastah-account")]).toEqual([null, t.SIGNED_OUT_OTHER_ACCOUNT, OMAR.email]);
  });
});

it("another tab gave the account its new email: this one follows, with its store and his words, and saves under it", async () => {
  const NEW = "sara.new@example.test";
  const t = await tab("/dashboard");
  await t.ready("goal", "products");
  /* a ticket reply held for Undo in this tab */
  sessionStorage.setItem(`seen-reply-draft-12:${ME.email}`, JSON.stringify({ text: "Hi", owner: ME.email }));
  session = NEW;
  local.setItem("bastah-account", NEW);
  window.dispatchEvent(Object.assign(new Event("storage"), { key: "bastah-account", storageArea: local }));
  /* named by the old email it would be refused as another account's */
  expect(await press(t)).toEqual({ result: "refused" });
  await settle();
  expect([went, t.kindNow("products"), sessionStorage.getItem(`seen-reply-draft-12:${NEW}`)]).toEqual([[], [], JSON.stringify({ text: "Hi", owner: NEW })]);
  expect((await press(t)).result).toBe("ok");
  expect(changed).toHaveLength(1);
});

describe("the account has its new email, but this browser never heard the answer", () => {
  const NEW = "sara.new@example.test";
  const lost = async () => {
    const tabs = new FakeStorage();
    const t = await tab("/settings", tabs);
    await t.ready("goal");
    local.setItem(`bastah-unsent:${ME.email}`, "work");
    session = NEW;
    return { t, tabs };
  };
  const still = async (t: Awaited<ReturnType<typeof tab>>) => {
    await settle();
    expect([t.stopped(), went, local.getItem("bastah-account"), local.getItem(`bastah-unsent:${NEW}`)]).toEqual([false, [], NEW, "work"]);
    expect((await press(t)).result).toBe("ok");
  };

  it("a read refused under the old one: the tab goes on under the new one, with his unsent work", async () => {
    const { t } = await lost();
    void t.reload();
    await still(t);
  });

  it("the page loaded again: the same", async () => still(await tab("/settings", (await lost()).tabs)));

  it("a session that is really another account's still ends this tab", async () => {
    const { t } = await lost();
    session = OMAR.email;
    void t.reload();
    await settle();
    expect([t.stopped(), went, local.getItem(`bastah-unsent:${OMAR.email}`)]).toEqual([true, ["/signup?tab=login&next=%2Fsettings"], null]);
  });
});

it("a read of the account he logged out of, refused late, never stops the guest in the same tab", async () => {
  const t = await tab("/signup");
  const answer = vi.mocked(fetch);
  let letGo = () => {};
  const held = new Promise<void>((r) => (letGo = r));
  vi.stubGlobal("fetch", async (path: string, o?: object) => (path.startsWith("/api/store/kinds") && (await held), answer(path, o)));
  void t.reload(["products"]);
  await settle();
  await t.logOut();
  t.sendAgain();
  letGo();
  await settle();
  expect((await press(t)).result).toBe("ok");
});

it("a suspended store: his page keeps nothing more, and nothing of his is left but his unsent words", async () => {
  local.setItem(`bastah-unsent:${ME.email}`, "work");
  local.setItem(`bastah-heard-done:${ME.email}`, "1");
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ result: "suspended", reason: "x" }), { status: 423 }));
  const t = await tab("/dashboard");
  expect(await press(t)).toEqual({ result: "refused" });
  expect([...local.kept.keys()].filter((k) => k.includes(ME.email) || k.startsWith("seen-"))).toEqual([`bastah-unsent:${ME.email}`]);
});

it("a refused read, and the session is his all the same: the tab goes on, and what could not be read is asked again", async () => {
  /* (a page that reads nothing early: opening.ts) */
  const t = await tab("/settings");
  await t.ready("goal");
  const asked = vi.mocked(fetch);
  let once = true;
  vi.stubGlobal("fetch", async (path: string, o?: object) => (path.startsWith("/api/store/kinds") && once ? ((once = false), new Response("{}", { status: 401 })) : asked(path, o)));
  expect(await t.ready("products")).toBe(false);
  await settle();
  expect([t.stopped(), t.kindNow("products")]).toEqual([false, []]);
  expect((await press(t)).result).toBe("ok");
  expect(went).toEqual([]);
});
